from django.contrib.auth import get_user_model
from django.test import Client, TestCase

from house.models import Property


def _login(staff=True):
    user = get_user_model().objects.create_user(username="o", email="o@example.com", password="x-Test-12345", is_staff=staff)
    client = Client()
    client.force_login(user)
    return client


class CrmObjectsTest(TestCase):
    def test_staff_only(self):
        self.assertEqual(_login(staff=False).get("/api/admin/crm/objects/").status_code, 403)

    def test_lists_every_object_with_coords_and_drafts(self):
        Property.objects.create(title="Будинок", address="Мукачево", price=100000, area=120, rooms=4, latitude=48.44, longitude=22.71)
        Property.objects.create(title="Чернетка", address="Хуст", price=50000, area=60, rooms=2, is_archived=True)
        data = _login().get("/api/admin/crm/objects/").json()
        self.assertEqual(data["count"], 2)
        by = {r["title"]: r for r in data["results"]}
        self.assertEqual(by["Будинок"]["lat"], 48.44)
        self.assertTrue(by["Чернетка"]["archived"])
        self.assertEqual(by["Будинок"]["photos"], 0)

    def test_create_keeps_currency_and_draft(self):
        client = _login()
        r = client.post("/api/properties/", {"title": "Ділянка", "address": "Ужгород", "price": 20000, "area": 10, "rooms": 0,
                                              "latitude": 48.6, "longitude": 22.3, "is_archived": True, "price_currency": "EUR"},
                        content_type="application/json")
        self.assertIn(r.status_code, (200, 201), r.content)
        obj = Property.objects.get(title="Ділянка")
        self.assertEqual(obj.price_currency, "EUR")
        self.assertTrue(obj.is_archived)


class CrmCameraPolicyTest(TestCase):
    def test_only_crm_page_may_use_camera(self):
        client = _login()
        crm = client.get("/crm/")
        self.assertIn("camera=(self)", crm.headers.get("Permissions-Policy", ""))
        self.assertIn("geolocation=(self)", crm.headers.get("Permissions-Policy", ""))
        site = client.get("/")
        self.assertNotIn("camera=(self)", site.headers.get("Permissions-Policy", ""))
