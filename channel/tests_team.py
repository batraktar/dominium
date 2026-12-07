from datetime import datetime
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import Client, TestCase, override_settings
from django.utils import timezone

from crm.models import Lead, LeadNote
from house.models import Property

from .models import BotChat, ChannelSettings, TeamGroup
from .schedule import KYIV
from .team_commands import parse_when

SECRET = "s" * 32
ON = dict(TELEGRAM_CLIENT_BOT_TOKEN="client-token", TELEGRAM_CLIENT_BOT_USERNAME="dom_bot",
          TELEGRAM_WEBHOOK_SECRET=SECRET, TELEGRAM_BOT_TOKEN="admin-token", TELEGRAM_CHAT_IDS=[1],
          SEO_CANONICAL_HOST="dominium.com.ua", SEO_CANONICAL_SCHEME="https")
TEAM = -1009


def _fake_call(method, data):
    if method == "createForumTopic":
        return {"message_thread_id": 77}
    return {"message_id": 1}


class WhenTest(TestCase):
    def test_parse(self):
        now = datetime(2026, 12, 8, 15, 0, tzinfo=KYIV)
        self.assertEqual(parse_when("2год подзвонити", now), (datetime(2026, 12, 8, 17, 0, tzinfo=KYIV), "подзвонити"))
        self.assertEqual(parse_when("30хв", now)[0].minute, 30)
        self.assertEqual(parse_when("завтра 10:00 показ", now), (datetime(2026, 12, 9, 10, 0, tzinfo=KYIV), "показ"))
        self.assertEqual(parse_when("18:30 текст", now)[0], datetime(2026, 12, 8, 18, 30, tzinfo=KYIV))
        self.assertEqual(parse_when("09:00 x", now)[0], datetime(2026, 12, 9, 9, 0, tzinfo=KYIV))  # passed: tomorrow
        self.assertEqual(parse_when("12.01 10:00 x", now)[0], datetime(2027, 1, 12, 10, 0, tzinfo=KYIV))
        self.assertIsNone(parse_when("колись", now)[0])


@override_settings(**ON)
@patch("channel.bot.send_to_managers")
@patch("channel.client_api.call", side_effect=_fake_call)
class TopicFlowTest(TestCase):
    def setUp(self):
        cfg = ChannelSettings.load()
        cfg.team_chat_id = TEAM
        cfg.save()
        self.client = Client()
        self.prop = Property.objects.create(title="Будинок біля замку", address="Кам'яниця", price=Decimal("70500"),
                                            area=75, rooms=2)

    def _hook(self, message):
        return self.client.post("/api/telegram/webhook/", {"message": message}, content_type="application/json",
                                HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN=SECRET)

    def _client(self, **kw):
        kw.setdefault("message_id", 5)
        self._hook({"chat": {"id": 555, "type": "private"}, "from": {"id": 555, "first_name": "Іван"}, **kw})

    def _manager(self, text, thread=77):
        self._hook({"chat": {"id": TEAM, "type": "supergroup"}, "from": {"id": 9, "first_name": "Оля"},
                    "message_thread_id": thread, "message_id": 8, "text": text})

    def _methods(self, call):
        return [c.args[0] for c in call.call_args_list]

    def test_topic_both_ways_and_commands(self, call, managers):
        with patch("channel.bot._property", return_value=self.prop):
            self._client(text=f"/start p{self.prop.pk}")
        self.assertIn("createForumTopic", self._methods(call))
        self.assertEqual(BotChat.objects.get().topic_id, 77)
        self._client(text="Є торг?")  # before the phone: copied into the topic, asked for the number once
        copies = [c.args[1] for c in call.call_args_list if c.args[0] == "copyMessage"]
        self.assertEqual((copies[-1]["chat_id"], copies[-1]["message_thread_id"]), (TEAM, 77))
        self._client(contact={"phone_number": "380671234567"})
        lead = Lead.objects.get()
        self.assertEqual((lead.phone, lead.property_id), ("+380671234567", self.prop.pk))
        managers.assert_not_called()  # with the group the notice goes into the topic, not the old chats
        self.assertIn("editForumTopic", self._methods(call))
        call.reset_mock()
        self._manager("Добрий день! Торг можливий.")
        to_client = [c.args[1] for c in call.call_args_list if c.args[0] == "copyMessage"][0]
        self.assertEqual(to_client["chat_id"], 555)
        lead.refresh_from_db()
        self.assertEqual(lead.status, "in_progress")
        self.assertTrue(LeadNote.objects.filter(text__startswith="Оля у боті: Добрий день").exists())
        self._manager("!нагадати 2год передзвонити")
        lead.refresh_from_db()
        self.assertEqual(lead.next_action, "передзвонити")
        self.assertGreater(lead.next_action_at, timezone.now())
        self._manager("!статус відмова дорого")
        lead.refresh_from_db()
        self.assertEqual((lead.status, lead.lost_reason), ("lost", "дорого"))
        self.assertIn("closeForumTopic", self._methods(call))
        self._manager("!нотатка дзвонив, не відповів")
        self.assertTrue(LeadNote.objects.filter(text="Оля: дзвонив, не відповів").exists())
        sent_to_client = [c.args[1]["chat_id"] for c in call.call_args_list if c.args[0] == "copyMessage"]
        self.assertEqual(sent_to_client, [555])  # commands never reach the client

    def test_reminder_lands_in_topic(self, call, managers):
        lead = Lead.objects.create(name="Іван", phone="+380671234567", channel="messenger", status="in_progress",
                                   next_action="показ", next_action_at=timezone.now())
        BotChat.objects.create(chat_id=555, lead=lead, topic_id=77)
        with patch("crm.management.commands.lead_reminders.send_to_managers") as old:
            call_command("lead_reminders", stdout=open("/dev/null", "w"))
        old.assert_not_called()
        msg = [c.args[1] for c in call.call_args_list if c.args[0] == "sendMessage"][0]
        self.assertEqual((msg["chat_id"], msg["message_thread_id"]), (TEAM, 77))
        self.assertIn("показ", msg["text"])


@override_settings(**ON)
class GroupChoiceTest(TestCase):
    def test_bot_added_and_staff_picks(self):
        hook = Client()
        hook.post("/api/telegram/webhook/", {"my_chat_member": {
            "chat": {"id": TEAM, "type": "supergroup", "title": "DOMINIUM · клієнти", "is_forum": True},
            "new_chat_member": {"status": "administrator", "can_manage_topics": True}}},
            content_type="application/json", HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN=SECRET)
        self.assertTrue(TeamGroup.objects.get().is_forum)
        staff = get_user_model().objects.create_user(username="boss", password="x", is_staff=True)
        admin = Client()
        admin.force_login(staff)
        state = admin.get("/api/admin/channel/").json()["bot"]
        self.assertEqual(state["groups"][0]["title"], "DOMINIUM · клієнти")
        bad = admin.post("/api/admin/channel/", {"team_chat_id": 123}, content_type="application/json")
        self.assertEqual(bad.status_code, 400)
        ok = admin.post("/api/admin/channel/", {"team_chat_id": TEAM}, content_type="application/json").json()
        self.assertEqual(ok["bot"]["team"]["title"], "DOMINIUM · клієнти")
