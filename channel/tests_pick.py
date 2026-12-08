"""The matching buttons of the client bot: the full path to the cards, «Хочу показ», subscription."""
from decimal import Decimal
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase, override_settings

from house.models import DealType, Property, PropertyType

from .models import BotChat
from .pick import matches
from .tests_team import ON, SECRET

CALL = "channel.client_api.call"


def _cb(data, mid=10):
    return {"callback_query": {"id": "q1", "data": data, "from": {"id": 555},
                               "message": {"message_id": mid, "chat": {"id": 555, "type": "private"}}}}


@override_settings(**ON, CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class PickTest(TestCase):
    def setUp(self):
        cache.clear()
        sale, rent = DealType.objects.create(name="Продаж"), DealType.objects.create(name="Оренда")
        house, flat = PropertyType.objects.create(name="Будинок", slug="b"), PropertyType.objects.create(name="Квартира", slug="k")
        self.cheap = Property.objects.create(title="Будинок у Хусті", address="Хуст, вул. Миру 1", price=Decimal("45000"),
                                             area=90, rooms=3, deal_type=sale, property_type=house)
        Property.objects.create(title="Дорогий будинок", address="Хуст, вул. Миру 2", price=Decimal("250000"),
                                area=300, rooms=6, deal_type=sale, property_type=house)
        Property.objects.create(title="Квартира в оренду", address="Ужгород, вул. Сна 3", price=Decimal("400"),
                                area=50, rooms=2, deal_type=rent, property_type=flat)

    def _hook(self, update):
        return self.client.post("/api/telegram/webhook/", update, content_type="application/json",
                                HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN=SECRET)

    @patch(CALL, return_value={"message_id": 1})
    def test_full_path_to_cards(self, call):
        for data in ("pk:go", "pk:d:s", "pk:k:h"):
            self._hook(_cb(data))
        city_step = [c for c in call.call_args_list if c.args[0] == "editMessageText"][-1].args[1]
        buttons = [b["text"] for row in city_step["reply_markup"]["inline_keyboard"] for b in row]
        self.assertIn("Хуст · 2", buttons)
        for data in ("pk:c:0", "pk:rm:3", "pk:b:1"):
            self._hook(_cb(data))
        photos = [c.args[1] for c in call.call_args_list if c.args[0] in ("sendPhoto", "sendMessage") and "Будинок у Хусті" in str(c.args[1])]
        self.assertEqual(len(photos), 1)
        self.assertNotIn("Дорогий", str(call.call_args_list))
        self.assertIn(f"pk:w:{self.cheap.id}", str(photos[0]["reply_markup"]))
        chat = BotChat.objects.get(chat_id=555)
        self.assertEqual((chat.pick["d"], chat.pick["k"], chat.pick["c"], chat.pick["lo"]), ("s", "h", "Хуст", 30000))

    @patch(CALL, return_value={"message_id": 1})
    def test_want_ties_object_and_asks_phone(self, call):
        self._hook(_cb(f"pk:w:{self.cheap.id}"))
        self.assertEqual(BotChat.objects.get(chat_id=555).property_id, self.cheap.id)
        asked = [c.args[1] for c in call.call_args_list if c.args[0] == "sendMessage"][-1]
        self.assertTrue(asked["reply_markup"]["keyboard"][0][0]["request_contact"])

    @patch(CALL, return_value={"message_id": 1})
    def test_subscribe_and_stop(self, call):
        self._hook(_cb("pk:sub"))
        self.assertTrue(BotChat.objects.get(chat_id=555).pick["subscribed"])
        self._hook({"message": {"chat": {"id": 555, "type": "private"}, "from": {"id": 555}, "text": "/stop"}})
        self.assertFalse(BotChat.objects.get(chat_id=555).pick["subscribed"])

    def test_rent_budget_and_any(self):
        rows = [{"d": "Оренда", "k": "Квартира", "city": "Ужгород", "rm": 2, "p": 400.0}]
        self.assertEqual(len(matches(rows, {"d": "r", "k": "f", "lo": 300, "hi": 500})), 1)
        self.assertEqual(len(matches(rows, {"d": "s"})), 0)
        self.assertEqual(len(matches(rows, {"d": "r", "k": "a", "rm": "a"})), 1)


@override_settings(**ON, CACHES={"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class NewObjectsTest(TestCase):
    @patch(CALL, return_value={"message_id": 1})
    def test_only_new_matching_objects_once(self, call):
        from datetime import timedelta

        from django.core.management import call_command
        from django.utils import timezone
        cache.clear()
        sale, house = DealType.objects.create(name="Продаж"), PropertyType.objects.create(name="Будинок", slug="b")
        old = Property.objects.create(title="Старий будинок", address="Хуст, Миру 1", price=Decimal("40000"), area=80,
                                      rooms=3, deal_type=sale, property_type=house)
        Property.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=3))
        BotChat.objects.create(chat_id=555, pick={"d": "s", "k": "h", "subscribed": True,
                                                  "at": (timezone.now() - timedelta(days=1)).isoformat()})
        Property.objects.create(title="Новий будинок", address="Хуст, Миру 5", price=Decimal("50000"), area=90,
                                rooms=3, deal_type=sale, property_type=house)
        call_command("bot_new_objects", stdout=open("/dev/null", "w"))
        text = str(call.call_args_list)
        self.assertIn("Новий будинок", text)
        self.assertNotIn("Старий будинок", text)
        call.reset_mock()
        cache.clear()
        call_command("bot_new_objects", stdout=open("/dev/null", "w"))
        self.assertNotIn("Новий будинок", str(call.call_args_list))


@override_settings(**ON)
class SetupTest(TestCase):
    @patch(CALL, return_value={"url": "https://dominium.com.ua/api/telegram/webhook/"})
    def test_webhook_gets_buttons_and_menu_opens_search(self, call):
        from django.core.management import call_command
        call_command("channel_bot_setup", stdout=open("/dev/null", "w"))
        sent = {c.args[0]: c.args[1] for c in call.call_args_list}
        self.assertIn("callback_query", sent["setWebhook"]["allowed_updates"])
        self.assertTrue(sent["setChatMenuButton"]["menu_button"]["web_app"]["url"].startswith("https://dominium.com.ua/search/"))
