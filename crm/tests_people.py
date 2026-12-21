"""People table (owner and client in one), the object CRM card and its feed."""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase

from house.models import Client, Property

from .models import Deal, Lead
from .models_work import ObjectEvent


class PeopleAndCardTests(TestCase):
    def setUp(self):
        self.staff = get_user_model().objects.create_user(username="m", email="m@example.com", password="x-Test-12345", is_staff=True, full_name="Оля")
        self.client.force_login(self.staff)
        self.prop = Property.objects.create(title="Будинок", address="Ужгород", price=Decimal("50000"), area=90, rooms=3)

    def _card(self):
        return self.client.get(f"/api/admin/crm/objects/{self.prop.id}/card/").json()

    def test_owner_can_also_be_client(self):
        r = self.client.post(f"/api/admin/crm/objects/{self.prop.id}/people/",
                             {"name": "Іван", "phone": "067 111 22 33", "role": "owner"}, content_type="application/json")
        self.assertEqual(r.status_code, 200)
        Lead.objects.create(name="Іван", phone="+380671112233")
        person = Client.objects.get(name="Іван")
        self.assertEqual(person.phone, "+380671112233")
        data = self.client.get(f"/api/admin/crm/people/{person.id}/").json()
        self.assertTrue(data["owner"])
        self.assertTrue(data["client"])
        self.assertEqual(data["object_list"][0]["id"], self.prop.id)

    def test_same_phone_is_one_person(self):
        Client.objects.create(crm_id=7, name="З Realtsoft", phone="0671112233")
        r = self.client.post("/api/admin/crm/people/", {"name": "Дубль", "phone": "+38 (067) 111-22-33"},
                             content_type="application/json")
        self.assertEqual(r.status_code, 200)
        self.assertFalse(r.json()["created"])
        self.assertEqual(Client.objects.count(), 1)

    def test_client_role_from_deal(self):
        Client.objects.create(name="Покупець", phone="0931234567")
        Deal.objects.create(title="Купівля", client_phone="+380931234567")
        found = self.client.get("/api/admin/crm/people/?role=client").json()["results"]
        self.assertEqual([p["name"] for p in found], ["Покупець"])

    def test_work_fields_go_to_feed(self):
        r = self.client.patch(f"/api/admin/crm/objects/{self.prop.id}/card/",
                              {"status": "ready", "manager_id": self.staff.id, "commission": "3", "tags": ["терміново"]},
                              content_type="application/json")
        self.assertEqual(r.status_code, 200)
        work = r.json()["work"]
        self.assertEqual((work["status"], work["commission"], work["tags"]), ("ready", "3.00", ["терміново"]))
        feed = r.json()["feed"]
        self.assertIn("Готовий до публікації", feed[0]["text"])
        self.assertEqual(feed[0]["who"], "Оля")

    def test_property_change_is_signed(self):
        r = self.client.patch(f"/api/properties/{self.prop.id}/", {"price": "45000"}, content_type="application/json")
        self.assertIn(r.status_code, (200, 202))
        event = ObjectEvent.objects.filter(property=self.prop, kind="change").first()
        self.assertIn("50 000 USD → 45 000 USD", event.text)
        self.assertEqual(event.author, self.staff)

    def test_sync_save_has_no_author(self):
        self.prop.title = "Будинок біля річки"
        self.prop.save()
        event = ObjectEvent.objects.filter(property=self.prop).first()
        self.assertEqual(event.kind, "sync")
        self.assertIn("Назва", event.text)

    def test_note_and_remove_person(self):
        self.client.post(f"/api/admin/crm/objects/{self.prop.id}/notes/", {"text": "Ключі в сусіда"},
                         content_type="application/json")
        self.client.post(f"/api/admin/crm/objects/{self.prop.id}/people/", {"name": "Марія", "role": "relative"},
                         content_type="application/json")
        link = self._card()["people"][0]["link_id"]
        r = self.client.delete(f"/api/admin/crm/objects/{self.prop.id}/people/{link}/")
        texts = [e["text"] for e in r.json()["feed"]]
        self.assertEqual(r.json()["people"], [])
        self.assertTrue(any("Ключі в сусіда" in t for t in texts))
        self.assertTrue(any(t.startswith("Прибрано: Марія") for t in texts))

    def test_needs_staff(self):
        self.client.logout()
        self.assertEqual(self.client.get("/api/admin/crm/people/").status_code, 403)
