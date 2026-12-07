"""Source tracking (UTM, contact clicks, consent) and the legal pages of the Carpaty site."""
import json
import uuid
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse

from house.models import JourneyEvent, JourneySession
from dominium_backend.views.lead_source import journey_source_line, source_label


def event(**updates):
    body = {"event_id": str(uuid.uuid4()), "session_id": "s-" + uuid.uuid4().hex[:10], "visitor_id": "v-1",
            "event_type": "page_view", "path": "/", "attribution": {"utm_source": "domria", "utm_medium": "listing"}}
    body.update(updates)
    return body


class TrackingTests(TestCase):
    def post(self, body, **extra):
        return self.client.post(reverse("journey_event"), json.dumps(body), content_type="application/json",
                                HTTP_USER_AGENT="TestBrowser/1.0", REMOTE_ADDR="203.0.113.7", **extra)

    def test_anonymous_visit_keeps_source_but_no_ip_agent_or_visitor_id(self):
        body = event(anonymous=True)
        self.assertEqual(self.post(body).status_code, 201)
        s = JourneySession.objects.get(session_id=body["session_id"])
        self.assertEqual((s.utm_source, s.utm_medium), ("domria", "listing"))
        self.assertIsNone(s.ip_address)
        self.assertEqual(s.user_agent, "")
        self.assertEqual(s.visitor_id, body["session_id"])
        # a later event in the same anonymous visit must not add them either
        self.post(event(session_id=body["session_id"], anonymous=True))
        s.refresh_from_db()
        self.assertIsNone(s.ip_address)

    def test_consented_visit_keeps_ip_and_visitor(self):
        body = event()
        self.post(body)
        s = JourneySession.objects.get(session_id=body["session_id"])
        self.assertEqual(s.visitor_id, "v-1")
        self.assertEqual(s.user_agent, "TestBrowser/1.0")

    def test_contact_click_keeps_known_channel_only(self):
        self.post(event(event_type="contact_click", metadata={"channel": "phone"}))
        self.post(event(event_type="contact_click", metadata={"channel": "<script>"}))
        channels = sorted(JourneyEvent.objects.values_list("metadata__channel", flat=True))
        self.assertEqual(channels, ["other", "phone"])

    def test_admin_report_names_sources_and_counts_calls(self):
        a, b = event(), event(attribution={"referrer_host": "https://www.olx.ua/d/uk/obyavlenie/x"})
        self.post(a)
        self.post(b)
        self.post(event(session_id=a["session_id"], event_type="contact_click", metadata={"channel": "phone"}))
        staff = get_user_model().objects.create_user(username="st", password="x", is_staff=True)
        self.client.force_login(staff)
        data = self.client.get(reverse("journey_analytics")).json()
        by_label = {row["label"]: row for row in data["sources"]}
        self.assertEqual(by_label["DOM.RIA"]["contacts"], 1)
        self.assertEqual(by_label["OLX"]["sessions"], 1)
        self.assertEqual(data["contact_channels"], [{"channel": "phone", "clicks": 1}])

    def test_source_label_and_lead_line(self):
        self.assertEqual(source_label("", ""), "прямий захід (посилання набрали або зберегли)")
        self.assertEqual(source_label("", "dom.ria.com"), "DOM.RIA")
        JourneySession.objects.create(session_id="lead-1", utm_source="domria", utm_medium="listing", utm_campaign="uzh_flat")
        self.assertEqual(journey_source_line("lead-1"), "\n📍 *Джерело:* DOM.RIA · listing · uzh flat")
        self.assertEqual(journey_source_line("missing"), "")

    @override_settings(TELEGRAM_BOT_TOKEN="token", TELEGRAM_CHAT_IDS=[1])
    def test_telegram_lead_message_says_where_the_client_came_from(self):
        JourneySession.objects.create(session_id="lead-2", utm_source="olx", utm_medium="listing")
        with patch("dominium_backend.views.public.requests.post") as send:
            send.return_value.raise_for_status.return_value = None
            r = self.client.post(reverse("consultation_api"), {"name": "Олена", "phone": "+380 67 123 45 67",
                                 "message": "Перегляд", "journey_session_id": "lead-2"})
        self.assertEqual(r.status_code, 200)
        self.assertIn("Джерело:* OLX · listing", send.call_args.kwargs["json"]["text"])


@override_settings(SITE_DESIGN="carpaty")
class LegalPagesTests(TestCase):
    def test_pages_open_with_operator_contacts(self):
        for name, title in (("legal_privacy", "Політика конфіденційності"), ("legal_cookies", "Політика кукі"),
                            ("legal_terms", "Умови користування")):
            r = self.client.get(reverse(name))
            self.assertEqual(r.status_code, 200, name)
            self.assertContains(r, f"<h1>{title}</h1>", html=False)
            self.assertContains(r, "Корятовича")

    @override_settings(SITE_OPERATOR={"brand": "DOMINIUM", "name": "ФОП Тест", "code": "1234567890", "email": "",
                                      "address": "м. Хуст", "phone": "+38 077 003 21 21"})
    def test_legal_name_and_code_show_when_set(self):
        self.assertContains(self.client.get(reverse("legal_privacy")), "ФОП Тест, код 1234567890")

    def test_every_carpaty_page_has_legal_bar_and_cookie_card(self):
        r = self.client.get(reverse("legal_terms"))
        self.assertContains(r, 'id="cookie-card"')
        self.assertContains(r, 'data-cookie-settings')
        self.assertContains(r, "carpaty/js/consent.js")
        self.assertNotContains(r, "maplibre-gl.js")
