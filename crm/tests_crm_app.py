from django.contrib.auth import get_user_model
from django.test import Client, TestCase
from django.utils import timezone

from .models import Deal, Lead


def _staff(name="m"):
    return get_user_model().objects.create_user(username=name, email=f"{name}@example.com", password="x-Test-12345", is_staff=True)


class CrmAppTest(TestCase):
    def test_crm_page_staff_only(self):
        self.assertEqual(Client().get("/crm/").status_code, 302)
        customer = get_user_model().objects.create_user(username="c", email="c@example.com", password="x-Test-12345")
        client = Client()
        client.force_login(customer)
        self.assertEqual(client.get("/crm/").status_code, 404)
        self.assertEqual(client.get("/api/admin/crm/today/").status_code, 403)

    def test_today_lists_due_steps_waiting_leads_and_deals_without_step(self):
        me = _staff()
        now = timezone.now()
        Lead.objects.create(name="Петро", status="in_progress", next_action="Подзвонити", next_action_at=now - timezone.timedelta(hours=1), manager=me)
        Lead.objects.filter(pk=Lead.objects.create(name="Чекає").pk).update(created_at=now - timezone.timedelta(hours=5))
        Deal.objects.create(client_name="Без кроку", manager=me)
        Deal.objects.create(client_name="Завтра", next_action_at=now + timezone.timedelta(days=2), manager=me)
        client = Client()
        client.force_login(me)
        data = client.get("/api/admin/crm/today/").json()
        self.assertEqual([s["who"] for s in data["steps"]], ["Петро"])
        self.assertEqual(data["overdue"], 1)
        self.assertEqual(data["waiting_count"], 1)
        self.assertEqual([d["who"] for d in data["no_step"]], ["Без кроку"])
        self.assertEqual(client.get("/api/admin/crm/today/?mine=1").json()["waiting_count"], 0)

    def test_stats_sources_conversion_and_team(self):
        me = _staff()
        Lead.objects.create(name="a", channel="olx", status="deal", manager=me)
        Lead.objects.create(name="b", channel="olx")
        Deal.objects.create(client_name="w", stage="won", closed_at=timezone.now(), commission=3000, manager=me)
        Deal.objects.create(client_name="l", stage="lost", closed_at=timezone.now(), lost_reason="Ціна")
        client = Client()
        client.force_login(me)
        data = client.get("/api/admin/crm/stats/?days=30").json()
        self.assertEqual(data["sources"], [{"label": "OLX", "leads": 2, "deals": 1}])
        self.assertEqual(data["lead_to_deal"], 50)
        self.assertEqual(data["commission_usd"], 3000.0)
        self.assertEqual(data["team"][0]["name"], "m")
        self.assertEqual(data["lost_reasons"], [{"label": "Ціна", "count": 1}])
        self.assertEqual(len(data["per_day"]), 30)
