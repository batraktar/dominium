"""Land is measured in sotkas everywhere a visitor sees it, other objects in m²."""
from tempfile import TemporaryDirectory

from django.core.files.base import ContentFile
from django.test import SimpleTestCase, TestCase, override_settings

from channel.compose import default_text
from house.management.commands.sync_crm_properties import _map_crm_item_to_property
from house.models import Property, PropertyImage, PropertyType
from house.services.area import area_m2, area_text
from house.services.site_data import build_rows


class AreaTextTests(SimpleTestCase):
    def test_units(self):
        self.assertEqual(area_text(15, "Земля під інд. будівництво"), "15 сот.")
        self.assertEqual(area_text(150, "Земля сільгосппризначення"), "1,5 га")
        self.assertEqual(area_text(1200, "Земля сільгосппризначення"), "12 га")
        self.assertEqual(area_text(1200, "Складське приміщення"), "1 200 м²")
        self.assertEqual(area_text(0, "Будинок"), "")
        self.assertEqual(area_m2(15, "Земля під сад, город"), 1500)
        self.assertEqual(area_m2(90, "Будинок"), 90)


class LandOnTheSiteTests(TestCase):
    def setUp(self):
        media = TemporaryDirectory()
        self.addCleanup(media.cleanup)
        self.enterContext(override_settings(MEDIA_ROOT=media.name))

    def test_crm_mapping_invents_nothing(self):
        land = _map_crm_item_to_property({"id": 1, "deal": "1", "realty_type": "20", "area_total": 15, "room_count": 1})
        house = _map_crm_item_to_property({"id": 2, "deal": "1", "realty_type": "3", "area_total": 90, "room_count": 4})
        store = _map_crm_item_to_property({"id": 3, "deal": "1", "realty_type": "12"})
        self.assertEqual([land["rooms"], house["rooms"], store["rooms"], store["area"]], [0, 4, 0, 0])

    def test_row_and_post(self):
        land = Property.objects.create(title="Ділянка", address="Хуст", price=20000, area=15, rooms=1,
                                       property_type=PropertyType.objects.create(name="Земля під інд. будівництво"))
        PropertyImage.objects.create(property=land, image=ContentFile(b"x", name="x.webp"), is_main=True)
        row = build_rows()[1][0]
        self.assertIsNone(row["rm"])
        page = self.client.get(land.get_absolute_url()).content.decode()
        self.assertNotIn("numberOfRooms", page)
        self.assertIn('"value":1500', page)
        text = default_text(land)
        self.assertIn("15 сот.", text)
        self.assertNotIn("м²", text)
        self.assertNotIn("кімн", text)
