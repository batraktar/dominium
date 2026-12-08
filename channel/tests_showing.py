"""Booking a viewing in the client bot and the managers' buttons in the group."""
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase, override_settings
from django.utils import timezone

from crm.models import Lead
from house.models import Property

from .models import BotChat, ChannelSettings
from .schedule import KYIV
from .tests_team import ON, SECRET, TEAM, _fake_call


def _query(data, room, kind, thread=None, text="Картка"):
    message = {"message_id": 31, "chat": {"id": room, "type": kind}, "text": text}
    if thread:
        message["message_thread_id"] = thread
    return {"callback_query": {"id": "q", "data": data, "from": {"id": 9, "first_name": "Оля"}, "message": message}}


@override_settings(**ON)
@patch("channel.showing.send_to_managers")
@patch("channel.client_api.call", side_effect=_fake_call)
class ShowingTest(TestCase):
    def setUp(self):
        cfg = ChannelSettings.load()
        cfg.team_chat_id = TEAM
        cfg.save()
        prop = Property.objects.create(title="Будинок біля замку", address="Хуст", price=Decimal("70500"), area=75, rooms=2)
        self.lead = Lead.objects.create(name="Іван", phone="+380501112233", property=prop)
        self.chat = BotChat.objects.create(chat_id=555, name="Іван", lead=self.lead, property=prop, topic_id=77)

    def _hook(self, update):
        self.client.post("/api/telegram/webhook/", update, content_type="application/json",
                         HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN=SECRET)

    def test_client_books_and_manager_confirms(self, call, managers):
        day = (timezone.now().astimezone(KYIV) + timedelta(days=2)).strftime("%Y%m%d")
        self._hook(_query(f"sh:d:{day}", 555, "private"))
        hours = [c.args[1] for c in call.call_args_list if c.args[0] == "editMessageText"][-1]
        self.assertIn(f"sh:t:{day}14", str(hours["reply_markup"]))
        self._hook(_query(f"sh:t:{day}14", 555, "private"))
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.next_action_at.astimezone(KYIV).hour, 14)
        to_team = [c.args[1] for c in call.call_args_list if c.args[0] == "sendMessage" and c.args[1]["chat_id"] == TEAM][-1]
        self.assertIn(f"sh:ok:555:{day}14", str(to_team["reply_markup"]))
        managers.assert_not_called()
        self._hook(_query(f"sh:ok:555:{day}14", TEAM, "supergroup", thread=77))
        to_client = [c.args[1] for c in call.call_args_list if c.args[0] == "sendMessage" and c.args[1]["chat_id"] == 555][-1]
        self.assertIn("Показ підтверджено", to_client["text"])
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, "showing")

    def test_status_and_reminder_buttons(self, call, managers):
        self._hook(_query("st:угода", TEAM, "supergroup", thread=77))
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, "deal")
        self._hook(_query("rm:2год", TEAM, "supergroup", thread=77))
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.next_action_at)
        self.assertEqual(BotChat.objects.get(chat_id=555).topic_id, 77)

    def test_no_group_goes_to_old_chats(self, call, managers):
        ChannelSettings.objects.update(team_chat_id=None)
        day = (timezone.now().astimezone(KYIV) + timedelta(days=1)).strftime("%Y%m%d")
        self._hook(_query(f"sh:t:{day}12", 555, "private"))
        managers.assert_called_once()
        self.assertIn("12:00", managers.call_args.args[0])
