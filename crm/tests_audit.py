"""Fixes from the CRM walk-through of 22.12: phones, search, clients in «Люди», deals tied to objects."""
from decimal import Decimal
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from house.models import Client, Property

from .models import Deal, DealEvent, Lead


class CrmAuditTests(TestCase):
    def setUp(self):
        self.staff = get_user_model().objects.create_user(
            username="m", email="m@example.com", password="x-Test-12345", is_staff=True, full_name="Оля")
        self.client.force_login(self.staff)
        self.prop = Property.objects.create(title="Будинок у Мукачеві", address="Мукачево", price=Decimal("2500000"),
                                            price_currency="UAH", area=90, rooms=3, is_archived=False)

    def _post(self, url, body):
        return self.client.post(url, body, content_type="application/json")

    def test_typed_phone_is_callable_and_person_is_remembered(self):
        r = self._post("/api/admin/leads/", {"name": "Іван", "phone": "067 111 22 33"})
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["phone"], "+380671112233")
        self.assertEqual(Client.objects.get().phone, "+380671112233")

    def test_known_person_is_not_doubled_or_renamed(self):
        Client.objects.create(crm_id=5, name="З Realtsoft", phone="0671112233")
        self._post("/api/admin/leads/", {"name": "Інше ім'я", "phone": "+38 067 111 22 33"})
        self.assertEqual(Client.objects.count(), 1)
        self.assertEqual(Client.objects.get().name, "З Realtsoft")

    def test_lead_search_by_spaced_phone_and_repeat_counter(self):
        Lead.objects.create(name="А", phone="+380671112233")
        Lead.objects.create(name="Б", phone="+380671112233", property=self.prop)
        Lead.objects.create(name="В", phone="+380509998877")
        rows = self.client.get("/api/admin/leads/", {"status": "", "q": "067 111 22"}).json()["results"]
        self.assertEqual({x["name"] for x in rows}, {"А", "Б"})
        self.assertTrue(all(x["times"] == 2 for x in rows))
        by_object = self.client.get("/api/admin/leads/", {"status": "", "q": "Мукачеві"}).json()["results"]
        self.assertEqual([x["name"] for x in by_object], ["Б"])

    def test_lead_knows_its_deal(self):
        lead = Lead.objects.create(name="К", phone="+380671119999")
        deal = self._post("/api/admin/deals/", {"lead_id": lead.id}).json()
        row = self.client.get("/api/admin/leads/", {"status": ""}).json()["results"][0]
        self.assertEqual(row["deal_id"], deal["id"])

    def test_only_my_leads(self):
        other = get_user_model().objects.create_user(username="o", email="o@example.com", password="x-Test-12345", is_staff=True)
        Lead.objects.create(name="Моя", phone="+380671110001", manager=self.staff)
        Lead.objects.create(name="Чужа", phone="+380671110002", manager=other)
        rows = self.client.get("/api/admin/leads/", {"status": "", "manager": "me"}).json()["results"]
        self.assertEqual([x["name"] for x in rows], ["Моя"])

    def test_source_label_matches_summary(self):
        lead = Lead.objects.create(name="С", phone="+380671112200", channel="site_form")
        data = self.client.get("/api/admin/leads/", {"status": ""}).json()
        row = next(x for x in data["results"] if x["id"] == lead.id)
        self.assertEqual(row["source"], "Заявка з сайту")
        self.assertIn("Заявка з сайту", [s["label"] for s in data["summary"]["sources"]])

    def test_note_on_missing_lead_is_404(self):
        self.assertEqual(self._post("/api/admin/leads/999/notes/", {"text": "x"}).status_code, 404)

    def test_clients_filter_finds_people_beyond_first_rows(self):
        for i in range(200):
            Client.objects.create(name=f"Власник {i}", phone=f"+38050{i:07d}")
        buyer = Client.objects.create(name="Покупець", phone="0931112233")
        Client.objects.filter(pk=buyer.pk).update(updated_at="2020-01-01T00:00:00Z")
        Lead.objects.create(name="Покупець", phone="+380931112233")
        data = self.client.get("/api/admin/crm/people/", {"role": "client"}).json()
        self.assertEqual([p["name"] for p in data["results"]], ["Покупець"])
        self.assertEqual(data["total"], 1)
        everyone = self.client.get("/api/admin/crm/people/", {"limit": 10}).json()
        self.assertEqual((len(everyone["results"]), everyone["total"]), (10, 201))

    def test_deal_from_object_keeps_its_currency_and_search_by_object(self):
        r = self._post("/api/admin/deals/", {"property_id": self.prop.id, "client_name": "Петро"})
        self.assertEqual(r.json()["currency"], "UAH")
        rows = self.client.get("/api/admin/deals/", {"q": "Мукачеві"}).json()["results"]
        self.assertEqual(len(rows), 1)
        rows = self.client.get("/api/admin/deals/", {"q": f"#{self.prop.id}"}).json()["results"]
        self.assertEqual(len(rows), 1)

    def test_deal_can_be_tied_to_an_object_later(self):
        deal = Deal.objects.create(client_name="Петро")
        r = self._post(f"/api/admin/deals/{deal.id}/", {"property_id": self.prop.id})
        self.assertEqual(r.json()["property"]["id"], self.prop.id)
        self.assertEqual(r.json()["title"], self.prop.title)
        self.assertEqual((r.json()["amount"], r.json()["currency"]), (2500000.0, "UAH"))
        self.assertTrue(DealEvent.objects.filter(deal=deal, text__contains=f"#{self.prop.id}").exists())
        r = self._post(f"/api/admin/deals/{deal.id}/", {"property_id": "999999"})
        self.assertEqual(r.status_code, 400)
        r = self._post(f"/api/admin/deals/{deal.id}/", {"property_id": ""})
        self.assertIsNone(r.json()["property"])

    def test_objects_list_carries_owner_and_work(self):
        owner = Client.objects.create(name="Віктор", phone="0676713902")
        Property.objects.filter(pk=self.prop.pk).update(client=owner)
        self.client.patch(f"/api/admin/crm/objects/{self.prop.id}/card/", {"status": "deposit", "manager_id": self.staff.id},
                          content_type="application/json")
        row = self.client.get("/api/admin/crm/objects/").json()["results"][0]
        self.assertEqual((row["owner"], row["owner_phone"]), ("Віктор", "0676713902"))
        self.assertEqual((row["work"], row["manager_id"]), ("deposit", self.staff.id))

    def test_live_object_without_card_is_not_called_not_ready(self):
        card = self.client.get(f"/api/admin/crm/objects/{self.prop.id}/card/").json()
        self.assertEqual(card["work"]["status"], "ready")

    def test_backfill_command_adds_clients_once(self):
        Lead.objects.create(name="Марія", phone="+380931112233")
        Lead.objects.create(name="Марія", phone="0931112233")
        Deal.objects.create(client_name="Олег", client_phone="+380661112233")
        out = StringIO()
        call_command("crm_people_from_leads", stdout=out)
        self.assertIn("Додано людей: 2", out.getvalue())
        call_command("crm_people_from_leads", stdout=StringIO())
        self.assertEqual(Client.objects.count(), 2)
