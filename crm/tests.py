import json
from unittest.mock import Mock, patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from house.models import JourneySession

from .models import Lead

SETTINGS = dict(
    CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}},
    TELEGRAM_BOT_TOKEN="dummy-token", TELEGRAM_CHAT_IDS=[123], CONSULTATION_RATE_LIMIT=100,
)


def _ok():
    response = Mock()
    response.raise_for_status = Mock()
    return response


@override_settings(**SETTINGS)
class LeadInboxTest(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        users = get_user_model()
        self.staff = users.objects.create_user(username="manager", email="m@example.com", password="x-Test-12345")
        self.staff.is_staff = True
        self.staff.save()
        self.client = Client()
        self.client.force_login(self.staff)

    def tearDown(self):
        from django.core.cache import cache
        cache.clear()  # the rate limit is per IP and must not leak into other test classes

    def _post(self, url, data):
        return self.client.post(url, data=json.dumps(data), content_type="application/json")

    @patch("dominium_backend.views.public.requests.post")
    def test_site_request_becomes_lead_with_source(self, mock_post):
        mock_post.return_value = _ok()
        JourneySession.objects.create(session_id="s1", utm_source="domria", utm_medium="profile")
        payload = {"name": "Іван", "phone": "+38 063 111 22 33", "message": "Хочу будинок",
                   "journey_session_id": "s1"}
        self.assertEqual(Client().post(reverse("consultation_api"), data=payload).status_code, 200)
        lead = Lead.objects.get()
        self.assertEqual(lead.phone, "+380631112233")
        self.assertEqual(lead.source_label, "DOM.RIA")
        self.assertEqual(lead.status, "new")

    @patch("dominium_backend.views.public.requests.post")
    def test_lead_saved_even_when_telegram_fails(self, mock_post):
        import requests
        mock_post.side_effect = requests.RequestException("down")
        response = Client().post(reverse("consultation_api"), data={"name": "Оля", "phone": "+380501234567", "message": "Привіт"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Lead.objects.count(), 1)

    def test_non_staff_gets_403(self):
        self.assertEqual(Client().get("/api/admin/leads/").status_code, 403)

    def test_manual_lead_status_manager_and_note(self):
        created = self._post("/api/admin/leads/", {"name": "Петро", "phone": "0991234567", "channel": "phone"})
        self.assertEqual(created.status_code, 201)
        lead_id = created.json()["id"]
        updated = self._post(f"/api/admin/leads/{lead_id}/", {"status": "showing", "manager_id": self.staff.id,
                                                             "next_action_at": "2030-01-01T10:00",
                                                             "next_action": "Показ будинку"})
        self.assertEqual(updated.json()["status"], "showing")
        self.assertEqual(updated.json()["manager_id"], self.staff.id)
        noted = self._post(f"/api/admin/leads/{lead_id}/notes/", {"text": "Хоче з ремонтом"})
        self.assertEqual(noted.json()["notes"][0]["text"], "Хоче з ремонтом")
        listing = self.client.get("/api/admin/leads/?status=open").json()
        self.assertEqual(len(listing["results"]), 1)
        self.assertEqual(listing["summary"]["status"][2]["count"], 1)
        self.assertEqual(listing["summary"]["sources"][0]["label"], "Дзвінок")

    @patch("crm.telegram.requests.post")
    def test_reminders_sent_once(self, mock_post):
        mock_post.return_value = _ok()
        past = timezone.now() - timezone.timedelta(hours=3)
        Lead.objects.create(name="А", phone="+1", next_action_at=past, next_action="Передзвонити")
        old = Lead.objects.create(name="Б", phone="+2")
        Lead.objects.filter(pk=old.pk).update(created_at=past)
        call_command("lead_reminders")
        call_command("lead_reminders")
        texts = [c.kwargs["json"]["text"] for c in mock_post.call_args_list]
        self.assertEqual(len(texts), 2)  # due step for A, 2-hour nudge for B; nothing repeats
        self.assertTrue(any("Передзвонити" in t for t in texts))


class CommandImportTest(TestCase):
    def test_reminder_command_imports_in_a_fresh_process(self):
        """The server timer starts the command first; a circular import once broke it there."""
        import subprocess
        import sys
        from pathlib import Path

        root = Path(__file__).resolve().parent.parent
        done = subprocess.run([sys.executable, "-c", "import django, os; os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'dominium_backend.settings'); django.setup(); import crm.management.commands.lead_reminders"],
                              cwd=root, capture_output=True, text=True, timeout=60)
        self.assertEqual(done.returncode, 0, done.stderr[-800:])
