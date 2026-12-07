from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from house.models import Property
from dominium_backend.views.trust_context import WEEKS, trust_context

ALL = "dominium_backend.views.trust_context.public_properties_queryset"


def make(i, days_ago):
    p = Property.objects.create(title=f"Об'єкт {i}", address="Хуст", price=Decimal("50000"), area=50, rooms=2, slug=f"obj-{i}")
    Property.objects.filter(pk=p.pk).update(created_at=timezone.now() - timedelta(days=days_ago))


class TrustContextTests(TestCase):
    def test_empty_base_hides_growth(self):
        ctx = trust_context()
        self.assertEqual(ctx["trust_added_30"], 0)
        self.assertFalse(ctx["trust_has_bars"])
        self.assertEqual(len(ctx["trust_weeks"]), WEEKS)

    def test_counts_only_real_dates(self):
        for i, d in enumerate([1, 3, 10, 20, 40, 80]):
            make(i, d)
        with mock.patch(ALL, side_effect=lambda qs: qs):
            ctx = trust_context()
        self.assertEqual(ctx["trust_total"], 6)
        self.assertEqual(ctx["trust_added_7"], 2)
        self.assertEqual(ctx["trust_added_30"], 4)
        self.assertEqual(sum(w["n"] for w in ctx["trust_weeks"]), 5)  # 80 days is outside the 7 weeks
        self.assertTrue(ctx["trust_has_bars"])
        self.assertEqual(max(w["h"] for w in ctx["trust_weeks"]), 100)


@override_settings(SITE_DESIGN="carpaty")
class TrustBandPageTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_band_on_home_without_unproven_claims(self):
        r = self.client.get(reverse("start_page"))
        self.assertContains(r, "Купуєте з юристом, а не навмання")
        self.assertContains(r, "Корятовича, 10")
        self.assertNotContains(r, "+0 за 30 днів")
        for claim in ("найбільш", "єдина мережа", "перша сертифікована"):
            self.assertNotIn(claim, r.content.decode().lower())
        # certification is shown only with a link to the public register entry
        self.assertContains(r, "Сертифіковано")
        self.assertContains(r, 'href="https://sfnu.ua/?rieltor=3082"')
        self.assertContains(r, "№2737")
        self.assertContains(r, "1 з 24")
        self.assertContains(r, "https://sfnu.ua/?rieltor=3161")
        self.assertContains(r, "Члени Спілки в нашій команді · 2")
        self.assertNotContains(r, "єдиний у Хусті")

    def test_meta_description_is_about_zakarpattia(self):
        r = self.client.get(reverse("start_page"))
        self.assertContains(r, "агенція нерухомості Закарпаття")


class OfficesTests(TestCase):
    def test_every_office_has_three_routes(self):
        from dominium_backend.offices import offices
        offs = offices()
        self.assertEqual([o["city"] for o in offs], ["Хуст", "Виноградів", "Ужгород"])
        for o in offs:
            self.assertTrue(o["routes"]["google"].startswith("https://www.google.com/maps/dir/?api=1&destination="))
            self.assertIn("navigate=yes", o["routes"]["waze"])
            self.assertTrue(o["routes"]["apple"].startswith("https://maps.apple.com/?daddr="))
        self.assertIn("48.176197,23.294535", offs[0]["routes"]["waze"])  # Хуст goes to the confirmed pin

    @override_settings(SITE_DESIGN="carpaty")
    def test_home_lists_offices_and_pins_only_confirmed(self):
        cache.clear()
        r = self.client.get(reverse("start_page"))
        for city in ("Хуст", "Виноградів", "Ужгород"):
            self.assertContains(r, f"<h4>{city}</h4>", html=False)
        pins = r.context["map_offices"]
        self.assertEqual([p["city"] for p in pins], ["Хуст"])
        self.assertContains(r, 'id="offices-data"')
