import json
from datetime import timedelta
from decimal import Decimal
from unittest.mock import Mock, patch

from django.test import Client, TestCase, override_settings
from django.utils import timezone

from crm.models import Lead, LeadNote
from house.models import DealType, Property, PropertyType

from . import news
from .compose import default_text, lead_link, plain
from .models import BotChat, ChannelPost, ChannelSettings, NewsItem
from .picker import queue
from .publish import publish_news
from .schedule import KYIV, day_plan, offset

SECRET = "s" * 32
ON = dict(TELEGRAM_BOT_TOKEN="dummy-token", TELEGRAM_CHANNEL_ID="@dominium_test", TELEGRAM_CLIENT_BOT_USERNAME="dom_bot", TELEGRAM_CLIENT_BOT_TOKEN="client-token",
          TELEGRAM_WEBHOOK_SECRET=SECRET, TELEGRAM_CHAT_IDS=[1], SEO_CANONICAL_HOST="dominium.com.ua",
          SEO_CANONICAL_SCHEME="https")
RSS = """<rss><channel>
<item><title>Ужгород наздогнав Краків: скільки коштує оренда квартир - Главком</title>
<link>https://news.example/1</link><pubDate>{d}</pubDate><source url="https://glavcom.ua">Главком</source>
<description>&lt;a href="x"&gt;Ужгород наздогнав Краків: скільки коштує оренда квартир&lt;/a&gt;</description></item>
<item><title>Атака на Київ: пошкоджено житло і нерухомість - ЕП</title>
<link>https://news.example/2</link><pubDate>{d}</pubDate></item>
<item><title>Ринок нерухомості Львова: ціни на житло зросли - Еспресо</title>
<link>https://news.example/3</link><pubDate>{d}</pubDate><source url="https://espreso.tv">Еспресо</source></item>
<item><title>Оренда квартир в Ужгороді: дорожче, ніж у Кракові - Четверта студія</title>
<link>https://news.example/5</link><pubDate>{d}</pubDate></item>
<item><title>Японський гігант нерухомості виходить на ринок - Vietnam.vn</title>
<link>https://news.example/6</link><pubDate>{d}</pubDate><source url="https://www.vietnam.vn">Vietnam.vn</source></item>
<item><title>Старі ціни на житло</title><link>https://news.example/4</link>
<pubDate>Thu, 18 Feb 2021 16:45:00 +0200</pubDate></item>
</channel></rss>"""


def _rss():
    return RSS.format(d=timezone.now().strftime("%a, %d %b %Y %H:%M:%S +0000"))


def _prop(**kw):
    data = dict(title="Продаж, Будинок, Кам'яниця", address="Кам’яниця, Ужанська", price=Decimal("70500"), area=75, rooms=2)
    data.update(kw)
    data.setdefault("property_type", PropertyType.objects.get_or_create(name="Будинок", slug="budynok")[0])
    data.setdefault("deal_type", DealType.objects.get_or_create(name="Продаж")[0])
    return Property.objects.create(**data)


@override_settings(**ON)
class TextAndScheduleTest(TestCase):
    def test_no_long_dashes(self):
        self.assertEqual(plain("Ужгород — Хуст – 2026"), "Ужгород - Хуст - 2026")

    def test_title_that_repeats_type_is_dropped(self):
        prop = _prop()
        self.assertNotIn("Продаж, Будинок", default_text(prop))
        prop.title = "Цегляний будинок біля замку — 75 м²"
        text = default_text(prop)
        self.assertIn("Цегляний будинок біля замку - 75 м²", text)
        self.assertNotIn("—", text)

    def test_lead_button_opens_bot(self):
        prop = _prop()
        self.assertEqual(lead_link(prop), f"https://t.me/dom_bot?start=p{prop.pk}")

    def test_random_minute_is_stable_and_in_range(self):
        cfg = ChannelSettings.load()  # defaults: 9,13,17,19,21 and up to +40 min
        now = timezone.now().astimezone(KYIV).replace(hour=8)
        values = [offset(cfg, now, s) for s in ("09:00", "13:00", "17:00", "19:00", "21:00")]
        self.assertTrue(all(0 <= v <= 40 for v in values))
        self.assertEqual(values, [offset(cfg, now, s) for s in ("09:00", "13:00", "17:00", "19:00", "21:00")])
        plan = day_plan(cfg, now)
        self.assertEqual([p["slot"] for p in plan], ["09:00", "13:00", "17:00", "19:00", "21:00"])
        self.assertEqual(plan[0]["at"], f"09:{values[0]:02d}")


@override_settings(**ON)
class NewsTest(TestCase):
    def test_parse_filters_war_and_old(self):
        cfg = ChannelSettings.load()
        cfg.news_sources = "https://news.example/rss"
        cfg.save()
        with patch("channel.news.requests.get", return_value=Mock(text=_rss(), raise_for_status=Mock())):
            self.assertEqual(news.fetch(cfg, force=True), 2)
            self.assertEqual(news.fetch(cfg), 0)  # once an hour
        titles = list(NewsItem.objects.order_by("url").values_list("title", "source", "local"))
        self.assertEqual(titles[0], ("Ужгород наздогнав Краків: скільки коштує оренда квартир", "Главком", True))
        self.assertEqual(titles[1][1], "Еспресо")

    def test_rotation_and_post(self):
        cfg = ChannelSettings.load()
        cfg.post_articles = False
        cfg.save()
        item = NewsItem.objects.create(url="https://n/1", title="Ціни на житло в Ужгороді", source="Главком",
                                       published_at=timezone.now(), local=True)
        kinds = [e["kind"] for e in queue(cfg, 4)]
        self.assertIn("news", kinds)
        with patch("channel.telegram_api.requests.post") as send:
            send.return_value = Mock(status_code=200, json=Mock(return_value={"ok": True, "result": {"message_id": 9}}))
            post = publish_news(item, auto=True, slot="09:00")
        self.assertEqual(post.status, "sent")
        data = send.call_args.kwargs["data"]
        self.assertIn("Джерело: Главком", data["text"])
        self.assertIn("https://n/1", data["reply_markup"])
        self.assertNotIn("news", [e["kind"] for e in queue(cfg, 4)])


@override_settings(**ON)
class BotTest(TestCase):
    def setUp(self):
        self.client = Client()
        self.prop = _prop()

    def _send(self, message, secret=SECRET):
        message.setdefault("chat", {"id": 555, "type": "private"})
        message.setdefault("from", {"id": 555, "first_name": "Іван", "username": "ivan"})
        return self.client.post("/api/telegram/webhook/", json.dumps({"message": message}),
                                content_type="application/json", HTTP_X_TELEGRAM_BOT_API_SECRET_TOKEN=secret)

    def test_secret_required(self):
        self.assertEqual(self._send({"text": "/start"}, secret="wrong").status_code, 403)

    @patch("channel.bot.send_to_managers")
    @patch("channel.client_api.call")
    def test_start_contact_lead_note(self, call, managers):
        with patch("channel.bot._property", return_value=self.prop):
            self.assertEqual(self._send({"text": f"/start p{self.prop.pk}"}).status_code, 200)
        first = call.call_args_list[0].args[1]
        self.assertIn("request_contact", str(first["reply_markup"]))
        self.assertIn("Кам'яниця", first["text"])
        self._send({"contact": {"phone_number": "380671234567", "user_id": 555}})
        lead = Lead.objects.get()
        self.assertEqual((lead.phone, lead.channel, lead.property_id, lead.name, lead.source_label),
                         ("+380671234567", "messenger", self.prop.pk, "Іван", "Telegram-бот"))
        self.assertIn("+380671234567", managers.call_args.args[0])
        self._send({"contact": {"phone_number": "380671234567", "user_id": 555}})
        self.assertEqual(Lead.objects.count(), 1)  # the same number twice is one lead
        self._send({"text": "А торг можливий?"})
        self.assertEqual(LeadNote.objects.get().text, "Клієнт у боті: А торг можливий?")

    @patch("channel.bot.send_to_managers")
    @patch("channel.client_api.call")
    def test_typed_phone_and_groups_ignored(self, call, managers):
        self._send({"text": "/start"})
        self._send({"text": "067 123 45 67"})
        self.assertEqual(Lead.objects.get().phone, "+380671234567")
        self._send({"text": "/start", "chat": {"id": -100, "type": "supergroup"}})
        self.assertFalse(BotChat.objects.filter(chat_id=-100).exists())
