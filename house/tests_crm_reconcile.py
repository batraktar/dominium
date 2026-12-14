"""The site must show what the CRM shows: late tags, new prices and closed objects."""
from datetime import datetime, timezone
from io import StringIO
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from django.core.files.base import ContentFile
from django.core.management import call_command
from django.test import TestCase, override_settings

from house.models import ExternalProperty, Property
from house.services.crm_import_policy import public_properties_queryset

CMD = "house.management.commands.sync_crm_properties"


def item(i, tag="реклама", **extra):
    return {"id": i, "deal": "1", "realty_type": "3", "name": f"Будинок {i}", "price": 50000 + i, "area_total": 90,
            "room_count": 3, "price_currency_id": "3", "tags_cache": tag, "created_at": "1790000000",
            "images": [{"fileUrl": f"http://crm.test/{i}.jpg"}], **extra}


@override_settings(REALTSOFT_SYNC_ENABLED=True)
class ReconcileTests(TestCase):
    def setUp(self):
        media = TemporaryDirectory()
        self.addCleanup(media.cleanup)
        self.enterContext(override_settings(MEDIA_ROOT=media.name))

    def sync(self, *passes, **options):
        """Each pass is one full reading of the CRM list, ten objects a page."""
        calls, state = list(passes), {"n": -1}

        def search(page=1, per_page=150, **_):
            if page == 1:
                state["n"] = min(state["n"] + 1, len(calls) - 1)
            items = calls[state["n"]]
            return items[(page - 1) * 10:page * 10] or items[-10:]  # past the end the CRM repeats the last page

        client = Mock(url="https://crm.test")
        client.search_estate.side_effect = search
        client.get_user.return_value = {}
        out, err = StringIO(), StringIO()
        photos = lambda crm_id, urls: [ContentFile(b"x", name=f"crm_{crm_id}_0.webp")]
        with patch(f"{CMD}.get_realtsoft_client", return_value=client), patch(f"{CMD}._prepare_images", side_effect=photos), \
                patch(f"{CMD}._sync_client", return_value=None), patch(f"{CMD}._download_image", return_value=None):
            call_command("sync_crm_properties", stdout=out, stderr=err, **options)
        return out.getvalue() + err.getvalue()

    def public(self):
        return set(public_properties_queryset().values_list("external_sources__crm_property_id", flat=True))

    def test_site_equals_tagged_list(self):
        self.sync([item(i) for i in range(30, 0, -1)])
        later = [item(i, tag="" if i == 5 else "реклама") for i in range(31, 0, -1) if i not in (7, 8)]
        out = self.sync(later)
        self.assertEqual(self.public(), set(range(1, 32)) - {5, 7, 8})
        self.assertIn("знято з сайту 2", out)

    def test_new_price_reaches_the_site(self):
        self.sync([item(1), item(2)])
        self.sync([item(1, price=41000), item(2)])
        self.assertEqual(Property.objects.get(external_id="1").price, 41000)

    def test_late_tag_is_published_with_its_crm_date(self):
        self.sync([item(2), item(1, tag="")])
        self.sync([item(2), item(1)])
        self.assertEqual(self.public(), {1, 2})
        self.assertEqual(Property.objects.get(external_id="1").created_at, datetime.fromtimestamp(1790000000, timezone.utc))

    def test_object_seen_in_the_second_pass_stays(self):
        self.sync([item(i) for i in range(8, 0, -1)])
        full = [item(i) for i in range(8, 0, -1)]
        self.sync([x for x in full if x["id"] != 3], full)
        self.assertIn(3, self.public())

    def test_crm_outage_takes_nothing_down(self):
        self.sync([item(i) for i in range(20, 0, -1)])
        out = self.sync([item(20)])
        self.assertEqual(len(self.public()), 20)
        self.assertIn("збій CRM", out)

    def test_partial_runs_never_take_objects_down(self):
        self.sync([item(i) for i in range(20, 0, -1)])
        self.sync([item(i) for i in range(20, 2, -1)], max_pages=1)
        self.sync([item(i) for i in range(20, 2, -1)], new_only=True)
        self.assertEqual(len(self.public()), 20)

    def test_housing_rent_and_rare_types_are_published(self):
        self.sync([item(4, deal="2", realty_type="1"), item(3, deal="2", realty_type="7"), item(2, realty_type="33"), item(1, realty_type="6")])
        self.assertEqual(self.public(), {1, 2, 3, 4})
        kinds = dict(Property.objects.values_list("external_id", "property_type__name"))
        self.assertEqual(kinds, {"4": "Квартира", "3": "Будинок", "2": "Інший об'єкт", "1": "Квартира"})

    def test_dry_run_changes_nothing(self):
        self.sync([item(i) for i in range(10, 0, -1)])
        out = self.sync([item(i) for i in range(10, 1, -1)], dry_run=True)
        self.assertIn("знято з сайту 1", out)
        self.assertEqual(len(self.public()), 10)
        self.assertTrue(ExternalProperty.objects.get(crm_property_id=1).is_import_eligible)
