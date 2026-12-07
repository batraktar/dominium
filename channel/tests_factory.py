import json
from datetime import datetime, timedelta
from decimal import Decimal
from io import StringIO
from unittest.mock import Mock, patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from house.models import Article, Property

from .models import ChannelPost, ChannelSettings
from .picker import queue, telegraph_turns
from .schedule import KYIV, day_plan, due_slot, parse_times
from .telegraph import article_nodes

ON = dict(TELEGRAM_BOT_TOKEN="dummy-token", TELEGRAM_CHANNEL_ID="@dominium_test", SEO_CANONICAL_HOST="dominium.com.ua",
          SEO_CANONICAL_SCHEME="https")
SEND = "channel.telegram_api.requests.post"
TGPH = "channel.telegraph._http"


def _tg_ok(message_id=77):
    return Mock(status_code=200, json=Mock(return_value={"ok": True, "result": {"message_id": message_id}}))


def _kyiv(h, m=0, day=8):  # 08.12.2026 is a Tuesday
    return datetime(2026, 12, day, h, m, tzinfo=KYIV)


def _article(n=1, **kw):
    data = dict(title=f"Стаття {n}", slug=f"stattia-{n}", summary="Коротко про ринок.", is_published=True,
                body="Перший абзац про ціни.\n\nЦіни в Хусті\n\nДругий абзац з цифрами.")
    data.update(kw)
    return Article.objects.create(**data)


def _prop(n=1, **kw):
    return Property.objects.create(title=f"Будинок {n}", address="Хуст", price=Decimal("85000"), area=120, rooms=4, **kw)


def _old_rules():
    """The rules these tests were written for: 3 fixed slots, no random minute, no news (no network)."""
    cfg = ChannelSettings.load()
    cfg.times, cfg.max_per_day, cfg.random_minutes, cfg.post_news, cfg.object_days = "10:00,14:00,19:00", 3, 0, False, 3
    cfg.save()
    return cfg


class ScheduleTest(TestCase):
    def test_parse_times(self):
        self.assertEqual(parse_times("19:00, 9.30;10:00 25:00 x"), ["09:30", "10:00", "19:00"])

    def test_due_window_and_once(self):
        cfg = _old_rules()  # 10:00,14:00,19:00, every day, 3 a day
        self.assertIsNone(due_slot(cfg, _kyiv(9, 59)))
        self.assertEqual(due_slot(cfg, _kyiv(10, 5)), "10:00")
        self.assertIsNone(due_slot(cfg, _kyiv(12, 30)))  # 10:00 missed more than 2 h ago: skipped, not late
        ChannelPost.objects.create(kind="object", text="x", status="failed", auto=True, slot="14:00", channel="@c")
        now = timezone.now().astimezone(KYIV).replace(hour=14, minute=20)
        if now.date() == timezone.now().astimezone(KYIV).date():
            self.assertIsNone(due_slot(cfg, now))  # a failed try uses the slot: no retry storm
            states = {p["slot"]: p["state"] for p in day_plan(cfg, now)}
            self.assertEqual(states["14:00"], "failed")

    def test_weekday_off_and_daily_cap(self):
        cfg = _old_rules()
        cfg.weekdays = "13"  # Monday, Wednesday
        self.assertIsNone(due_slot(cfg, _kyiv(10, 5)))  # Tuesday
        self.assertEqual(day_plan(cfg, _kyiv(10, 5))[0]["state"], "off")


class PickerTest(TestCase):
    def test_alternates_and_skips_sent_old_unpublished(self):
        cfg = _old_rules()
        p1, p2 = _prop(1), _prop(2)
        a1 = _article(1)
        _article(2, is_published=False)
        old = _article(3)
        Article.objects.filter(pk=old.pk).update(published_at=timezone.now() - timedelta(days=40))
        ChannelPost.objects.create(kind="object", property=p1, text="x", status="sent", auto=True, channel="@c")
        kinds = [(e["kind"], e["item"].pk) for e in queue(cfg)]
        self.assertEqual(kinds, [("article", a1.pk), ("object", p2.pk)])  # last auto was an object → article first
        cfg.post_articles = False
        self.assertEqual([e["kind"] for e in queue(cfg)], ["object"])

    def test_telegraph_share(self):
        cfg = _old_rules()
        cfg.telegraph_share = 30
        self.assertEqual(sum(telegraph_turns(cfg, 10)), 3)
        cfg.telegraph_share = 0
        self.assertFalse(any(telegraph_turns(cfg, 10)))


@override_settings(**ON)
class FactoryRunTest(TestCase):
    def setUp(self):
        cache.clear()
        cfg = _old_rules()
        cfg.autopost, cfg.telegraph_share = True, 100
        cfg.save()
        self.article = _article(1)

    def _run(self):
        out = StringIO()
        call_command("channel_autopost", stdout=out, stderr=out)
        return out.getvalue()

    @patch(TGPH)
    @patch(SEND)
    @patch("channel.management.commands.channel_autopost.due_slot", return_value="14:00")
    def test_slot_posts_article_via_telegraph(self, _slot, send, tgph):
        send.return_value = _tg_ok(5)
        tgph.side_effect = [Mock(json=Mock(return_value={"ok": True, "result": {"access_token": "tok"}})),
                            Mock(json=Mock(return_value={"ok": True, "result": {"url": "https://telegra.ph/Stattia-1"}}))]
        self.assertIn("опубліковано", self._run())
        post = ChannelPost.objects.get()
        self.assertEqual((post.kind, post.slot, post.auto, post.telegraph_url), ("article", "14:00", True, "https://telegra.ph/Stattia-1"))
        buttons = json.loads(send.call_args.kwargs["data"]["reply_markup"])["inline_keyboard"][0]
        self.assertEqual(buttons[0]["url"], "https://telegra.ph/Stattia-1")
        self.assertEqual(ChannelSettings.load().telegraph_token, "tok")
        page = tgph.call_args.args[1]
        self.assertEqual([n["tag"] for n in page["content"]][:3], ["p", "h3", "p"])
        self.assertIn("черга порожня", self._run())  # the article went out: not posted twice

    @patch(SEND)
    def test_off_does_nothing(self, send):
        cfg = _old_rules()
        cfg.autopost = False
        cfg.save()
        self.assertIn("вимкнено", self._run())
        send.assert_not_called()

    @patch(SEND)
    @patch(TGPH)
    @patch("channel.management.commands.channel_autopost.due_slot", return_value="10:00")
    def test_telegraph_down_falls_back_to_site_link(self, _slot, tgph, send):
        import requests
        tgph.side_effect = requests.RequestException("down")
        send.return_value = _tg_ok()
        self._run()
        post = ChannelPost.objects.get()
        self.assertEqual((post.status, post.telegraph_url), ("sent", ""))
        buttons = json.loads(send.call_args.kwargs["data"]["reply_markup"])["inline_keyboard"][0]
        self.assertIn("utm_source=telegram", buttons[0]["url"])


@override_settings(**ON)
class FactoryApiTest(TestCase):
    def setUp(self):
        cache.clear()
        staff = get_user_model().objects.create_user(username="adm", email="a@example.com", password="x-Test-12345")
        staff.is_staff = True
        staff.save()
        self.admin = Client()
        self.admin.force_login(staff)
        self.url = reverse("channel_factory")

    def test_forbidden_for_visitors(self):
        self.assertEqual(Client().get(self.url).status_code, 403)
        self.assertEqual(Client().post(reverse("channel_publish_next")).status_code, 403)

    def test_save_rules_and_validation(self):
        r = self.admin.post(self.url, json.dumps({"autopost": True, "times": "9:00, 18:30", "weekdays": "12345",
                                                  "telegraph_share": 50, "post_objects": False}),
                            content_type="application/json")
        self.assertEqual(r.status_code, 200)
        cfg = ChannelSettings.load()
        self.assertEqual((cfg.autopost, cfg.times, cfg.weekdays, cfg.telegraph_share, cfg.post_objects),
                         (True, "09:00,18:30", "12345", 50, False))
        self.assertEqual([p["slot"] for p in r.json()["today"]], ["09:00", "18:30"])
        bad = self.admin.post(self.url, json.dumps({"times": "ніколи", "telegraph_share": 300}), content_type="application/json")
        self.assertEqual(set(bad.json()["errors"]), {"times", "telegraph_share"})

    @patch(SEND)
    def test_publish_next_now(self, send):
        send.return_value = _tg_ok(9)
        self.assertEqual(self.admin.post(reverse("channel_publish_next")).status_code, 409)  # empty queue
        _prop(1)
        r = self.admin.post(reverse("channel_publish_next"))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["post"]["kind"], "object")
        self.assertFalse(ChannelPost.objects.get().auto)


class TelegraphNodesTest(TestCase):
    def test_nodes_and_link(self):
        nodes = article_nodes(_article(1), "https://dominium.com.ua/x")
        self.assertEqual([n["tag"] for n in nodes], ["p", "h3", "p", "p"])
        self.assertEqual(nodes[-1]["children"][1]["attrs"]["href"], "https://dominium.com.ua/x")
