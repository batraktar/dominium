"""Deals board: staff only, created from a lead or by hand, stage moves are logged, sums only in dollars."""
import json

from django.contrib.auth import get_user_model
from django.test import Client, TestCase

from .models import Deal, Lead


class DealsApiTest(TestCase):
    def setUp(self):
        users = get_user_model()
        self.staff = users.objects.create_user(username="manager", email="m@example.com", password="x-Test-12345", is_staff=True)
        self.client = Client()
        self.client.force_login(self.staff)

    def post(self, url, data):
        return self.client.post(url, json.dumps(data), content_type="application/json")

    def test_visitors_and_customers_are_refused(self):
        self.assertEqual(Client().get("/api/admin/deals/").status_code, 403)
        user = get_user_model().objects.create_user(username="buyer", email="b@example.com", password="x-Test-12345")
        other = Client()
        other.force_login(user)
        self.assertEqual(other.get("/api/admin/deals/").status_code, 403)

    def test_deal_from_lead_copies_client_and_marks_lead(self):
        lead = Lead.objects.create(name="Ольга", phone="+380501112233", manager=self.staff)
        response = self.post("/api/admin/deals/", {"lead_id": lead.id})
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual((body["client_name"], body["client_phone"], body["stage"]), ("Ольга", "+380501112233", "new"))
        lead.refresh_from_db()
        self.assertEqual(lead.status, "deal")

    def test_empty_deal_is_refused(self):
        self.assertEqual(self.post("/api/admin/deals/", {}).status_code, 400)

    def test_stage_move_is_logged_and_closing_sets_date(self):
        deal = Deal.objects.create(client_name="Іван", amount=50000)
        body = self.post(f"/api/admin/deals/{deal.id}/", {"stage": "deposit", "commission": "1 500"}).json()
        self.assertEqual(body["stage_label"], "Завдаток")
        self.assertEqual(body["commission"], 1500.0)
        self.assertIn("Новий → Завдаток", [e["text"] for e in body["events"]])
        self.assertIsNone(body["closed_at"])
        body = self.post(f"/api/admin/deals/{deal.id}/", {"stage": "won"}).json()
        self.assertIsNotNone(body["closed_at"])

    def test_negative_money_is_ignored(self):
        deal = Deal.objects.create(client_name="Іван")
        body = self.post(f"/api/admin/deals/{deal.id}/", {"amount": "-5"}).json()
        self.assertIsNone(body["amount"])

    def test_board_sums_only_dollars(self):
        Deal.objects.create(client_name="A", amount=40000, currency="USD", stage="showing")
        Deal.objects.create(client_name="B", amount=900000, currency="UAH", stage="showing")
        showing = next(s for s in self.client.get("/api/admin/deals/").json()["summary"] if s["key"] == "showing")
        self.assertEqual((showing["count"], showing["amount"]), (2, 40000.0))

    def test_note_is_added(self):
        deal = Deal.objects.create(client_name="Іван")
        body = self.post(f"/api/admin/deals/{deal.id}/notes/", {"text": "Показ у суботу"}).json()
        self.assertEqual(body["events"][-1]["text"], "Показ у суботу")


class DealRemindersTest(TestCase):
    def test_due_step_is_sent_once_and_closed_deals_are_skipped(self):
        from unittest.mock import patch
        from django.utils import timezone
        from .deal_reminders import remind_deals
        past = timezone.now() - timezone.timedelta(minutes=5)
        Deal.objects.create(client_name="Іван", next_action="Показ", next_action_at=past)
        Deal.objects.create(client_name="Закрита", next_action="—", next_action_at=past, stage="won")
        with patch("crm.deal_reminders.send_to_managers", return_value=True) as send:
            self.assertEqual(remind_deals(timezone.now()), 1)
            self.assertEqual(remind_deals(timezone.now()), 0)
        self.assertIn("Показ", send.call_args[0][0])


class MyDealsTest(TestCase):
    def test_my_deals_filter(self):
        users = get_user_model()
        me = users.objects.create_user(username="me", email="me@example.com", password="x-Test-12345", is_staff=True)
        other = users.objects.create_user(username="o", email="o@example.com", password="x-Test-12345", is_staff=True)
        Deal.objects.create(client_name="Моя", manager=me)
        Deal.objects.create(client_name="Чужа", manager=other)
        client = Client()
        client.force_login(me)
        names = [d["client_name"] for d in client.get("/api/admin/deals/?manager=me").json()["results"]]
        self.assertEqual(names, ["Моя"])
