from decimal import Decimal
from io import StringIO

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase

from house.management.commands.sync_crm_properties import (
    _build_address_parts,
    _map_crm_item_to_property,
)
from house.models import ExternalProperty, Property
from house.services.crm_locality import (
    clean_coordinates,
    clean_title,
    nearest_place,
    resolve_locality,
)

VYNOHRADIV = {"map_lat": 48.1450, "map_lng": 23.0300, "region_id": 2826}


class CleanTitleTests(SimpleTestCase):
    def test_dots_between_words_become_commas(self):
        self.assertEqual(
            clean_title("Продаж . Квартира .Корзо. Центр .Ужгород"),
            "Продаж, Квартира, Корзо, Центр, Ужгород",
        )

    def test_abbreviation_dots_are_kept(self):
        self.assertEqual(clean_title("Продаж будинку у м. Ужгород"), "Продаж будинку у м. Ужгород")
        self.assertEqual(clean_title("Продаж будинку с. Стеблівка."), "Продаж будинку с. Стеблівка")

    def test_empty_title(self):
        self.assertEqual(clean_title(None), "")


class CoordinatesTests(SimpleTestCase):
    def test_zero_or_missing_coordinates_are_dropped(self):
        self.assertEqual(clean_coordinates({"map_lat": 0, "map_lng": 0}), (None, None))
        self.assertEqual(clean_coordinates({}), (None, None))

    def test_zakarpattia_object_outside_oblast_is_dropped(self):
        self.assertEqual(
            clean_coordinates({"map_lat": 50.45, "map_lng": 30.52, "region_id": 2826}),
            (None, None),
        )

    def test_coordinates_inside_oblast_are_kept(self):
        self.assertEqual(clean_coordinates(VYNOHRADIV), (48.1450, 23.0300))

    def test_nearest_place(self):
        self.assertEqual(nearest_place(48.1450, 23.0300), "Виноградів")
        self.assertEqual(nearest_place(50.45, 30.52), "")


class LocalityTests(TestCase):
    def test_known_city_id_wins(self):
        self.assertEqual(resolve_locality({"city_id": 2943, **VYNOHRADIV}), "Ужгород")

    def test_unknown_city_id_uses_coordinates(self):
        self.assertEqual(resolve_locality({"city_id": 999999, **VYNOHRADIV}), "Виноградів")

    def test_consensus_beats_one_badly_geocoded_object(self):
        for crm_id in (1, 2, 3):
            prop = Property.objects.create(title="t", address="a", price=1, area=1, rooms=1)
            ExternalProperty.objects.create(
                crm_property_id=crm_id,
                property=prop,
                source="realtsoft",
                raw_data={"city_id": 777, **VYNOHRADIV},
            )
        berehove = {"city_id": 777, "map_lat": 48.2050, "map_lng": 22.6440, "region_id": 2826}
        self.assertEqual(resolve_locality(berehove), "Виноградів")
        self.assertEqual(resolve_locality(berehove, use_consensus=False), "Берегове")

    def test_tie_keeps_each_object_in_its_own_settlement(self):
        berehove = {"city_id": 777, "map_lat": 48.2050, "map_lng": 22.6440, "region_id": 2826}
        vynohradiv = {"city_id": 777, **VYNOHRADIV}
        for crm_id, raw in ((1, vynohradiv), (2, berehove)):
            prop = Property.objects.create(title="t", address="a", price=1, area=1, rooms=1)
            ExternalProperty.objects.create(crm_property_id=crm_id, property=prop, source="realtsoft", raw_data=raw)
        self.assertEqual(resolve_locality(berehove), "Берегове")
        self.assertEqual(resolve_locality(vynohradiv), "Виноградів")

    def test_public_address_has_no_flat_number(self):
        parts = _build_address_parts(
            {"city_id": 2943, "street_name": "Корзо", "house_num": "5", "apartment": "12"}
        )
        self.assertEqual(parts, ["Ужгород", "Корзо, 5"])


class PriceMappingTests(TestCase):
    def test_price_per_square_meter_uses_full_object_price(self):
        mapped = _map_crm_item_to_property(
            {"id": 1, "price": 700, "price_kind": "per_sqr", "price_per_object": 1400000}
        )
        self.assertEqual(mapped["price"], Decimal("1400000"))

    def test_plain_price_is_kept(self):
        mapped = _map_crm_item_to_property({"id": 1, "price": 85000})
        self.assertEqual(mapped["price"], Decimal("85000"))


class RefreshCommandTests(TestCase):
    def test_refresh_updates_stored_objects_without_crm(self):
        prop = Property.objects.create(
            title="Продаж . Квартира", address="Корзо, 5, кв. 12", price=700, area=50, rooms=2
        )
        ExternalProperty.objects.create(
            crm_property_id=10,
            property=prop,
            source="realtsoft",
            raw_data={
                "id": 10,
                "name": "Продаж . Квартира",
                "price": 700,
                "price_kind": "per_sqr",
                "price_per_object": 35000,
                "city_id": 2943,
                "street_name": "Корзо",
                "house_num": "5",
                "apartment": "12",
            },
        )
        out = StringIO()
        call_command("refresh_crm_fields", "--dry-run", stdout=out)
        prop.refresh_from_db()
        self.assertEqual(prop.price, Decimal("700"))

        call_command("refresh_crm_fields", stdout=out)
        prop.refresh_from_db()
        self.assertEqual(prop.title, "Продаж, Квартира")
        self.assertEqual(prop.address, "Ужгород, Корзо, 5")
        self.assertEqual(prop.price, Decimal("35000"))


class SettlementInStreetTests(TestCase):
    def test_village_typed_into_street_becomes_settlement(self):
        item = {"city_id": 2941, "street_name": "с. Тячівка", "map_lat": 48.0116, "map_lng": 23.5784}
        self.assertEqual(_build_address_parts(item), ["Тячівка"])


class LocationFilterTests(TestCase):
    def setUp(self):
        for address in ("Хуст, Миру, 3", "Ужгород, Хустська, 5", "м. Хуст, Шевченка, 1", "Виноградів", "Виноградів"):
            Property.objects.create(title="t", address=address, price=1, area=1, rooms=1)

    def test_filter_matches_whole_settlement_only(self):
        from house.services.property_locations import location_filter

        found = set(Property.objects.filter(location_filter("Хуст")).values_list("address", flat=True))
        self.assertEqual(found, {"Хуст, Миру, 3", "м. Хуст, Шевченка, 1"})
        self.assertEqual(Property.objects.filter(location_filter("Виноградів")).count(), 2)

    def test_settlement_counts(self):
        from house.services.property_locations import settlement_counts

        counts = {item["name"]: item["count"] for item in settlement_counts()}
        self.assertEqual(counts["Хуст"], 2)
        self.assertEqual(counts["Ужгород"], 1)
        self.assertEqual(counts["Виноградів"], 2)


class ClearWrongCoordinatesTests(TestCase):
    def test_refresh_clears_coordinates_outside_oblast(self):
        prop = Property.objects.create(
            title="t", address="Ужгород", price=1, area=1, rooms=1, latitude=49.54, longitude=23.69
        )
        ExternalProperty.objects.create(
            crm_property_id=11,
            property=prop,
            source="realtsoft",
            raw_data={"id": 11, "name": "t", "price": 1, "city_id": 2943,
                      "region_id": 2826, "map_lat": 49.54, "map_lng": 23.69},
        )
        call_command("refresh_crm_fields", stdout=StringIO())
        prop.refresh_from_db()
        self.assertIsNone(prop.latitude)
        self.assertIsNone(prop.longitude)


class VillageWithStreetTests(TestCase):
    def test_village_prefix_and_street_are_split(self):
        item = {"city_id": 2941, "street_name": "село Велика Уголька, вул. Центральна",
                "house_num": "309", "map_lat": 48.0116, "map_lng": 23.5784}
        self.assertEqual(_build_address_parts(item), ["Велика Уголька", "вул. Центральна, 309"])
