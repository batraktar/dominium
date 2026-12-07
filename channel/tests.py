import json
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from unittest.mock import Mock, patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import Client, TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from house.models import DealType, Property, PropertyType

from .compose import default_text
from .models import ChannelPost

ON = dict(TELEGRAM_BOT_TOKEN="dummy-token", TELEGRAM_CHANNEL_ID="@dominium_test", SEO_CANONICAL_HOST="dominium.com.ua",
          SEO_CANONICAL_SCHEME="https")
SEND = "channel.telegram_api.requests.post"


def _tg_ok(message_id=77):
    response = Mock(status_code=200)
    response.json.return_value = {"ok": True, "result": {"message_id": message_id}}
    return response


def _prop(**kw):
    data = dict(title="Будинок у Хусті", address="Хуст, вул. Райдужна", price=Decimal("85000"), area=120, rooms=4,
                description="<p>Сучасний будинок у тихому районі, поруч школа. Другий рядок.</p>")
    data.update(kw)
    return Property.objects.create(**data)


@override_settings(**ON)
class ChannelPostTest(TestCase):
    def setUp(self):
        cache.clear()
        self.prop = _prop(property_type=PropertyType.objects.create(name="Будинок"),
                          deal_type=DealType.objects.create(name="Продаж"))
        staff = get_user_model().objects.create_user(username="admin1", email="a@example.com", password="x-Test-12345")
        staff.is_staff = True
        staff.save()
        self.admin = Client()
        self.admin.force_login(staff)
        self.url = reverse("channel_property", args=[self.prop.pk])

    def test_default_text(self):
        text = default_text(self.prop)
        self.assertIn("🏡 Будинок · продаж", text)
        self.assertIn("85 000 $ · 120 м² · 4 кімн.", text)
        self.assertIn("Сучасний будинок у тихому районі, поруч школа.", text)
        self.assertNotIn("Другий рядок", text)
        self.assertIn("📞 +38 077 003 21 21", text)

    def test_anonymous_forbidden(self):
        self.assertEqual(Client().get(self.url).status_code, 403)
        self.assertEqual(Client().post(self.url, "{}", content_type="application/json").status_code, 403)

    @patch(SEND)
    def test_admin_publishes_edited_text(self, post):
        post.return_value = _tg_ok(77)
        data = self.admin.get(self.url).json()
        self.assertTrue(data["configured"])
        response = self.admin.post(self.url, json.dumps({"text": "Мій текст"}), content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["post"]["url"], "https://t.me/dominium_test/77")
        saved = ChannelPost.objects.get()
        self.assertEqual((saved.status, saved.text, saved.auto, saved.message_id), ("sent", "Мій текст", False, 77))
        sent = post.call_args.kwargs["data"]
        self.assertEqual(sent["chat_id"], "@dominium_test")
        buttons = json.loads(sent["reply_markup"])["inline_keyboard"][0]
        self.assertIn("utm_source=telegram", buttons[0]["url"])
        self.assertIn("utm_campaign=manual", buttons[0]["url"])
        self.assertTrue(buttons[1]["url"].endswith("#o-lead"))

    @patch(SEND)
    def test_telegram_error_is_saved(self, post):
        post.return_value = Mock(status_code=400, json=Mock(return_value={"ok": False, "description": "Bad Request: chat not found"}))
        response = self.admin.post(self.url, "{}", content_type="application/json")
        self.assertEqual(response.status_code, 502)
        self.assertIn("Канал не знайдено", ChannelPost.objects.get().error)
        self.assertEqual(post.call_count, 1)  # no second try as text when the channel is wrong

    @patch(SEND)
    def test_main_photo_sent_as_jpeg(self, post):
        import io
        import tempfile

        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image

        from house.models import PropertyImage

        buf = io.BytesIO()
        Image.new("RGBA", (40, 30), (200, 100, 50, 255)).save(buf, "PNG")
        post.return_value = _tg_ok()
        with tempfile.TemporaryDirectory() as media, self.settings(MEDIA_ROOT=media):
            PropertyImage.objects.create(property=self.prop, image=SimpleUploadedFile("a.png", buf.getvalue()), is_main=True)
            self.admin.post(self.url, "{}", content_type="application/json")
        self.assertTrue(post.call_args.args[0].endswith("/sendPhoto"))
        photo = post.call_args.kwargs["files"]["photo"][1]
        self.assertEqual(photo[:3], b"\xff\xd8\xff")  # JPEG, Telegram accepts it as a photo

    @patch(SEND)
    def test_archived_object_not_published(self, post):
        self.prop.is_archived = True
        self.prop.save()
        self.admin.post(self.url, "{}", content_type="application/json")
        post.assert_not_called()
        self.assertEqual(ChannelPost.objects.get().status, "failed")

    @override_settings(TELEGRAM_CHANNEL_ID="")
    @patch(SEND)
    def test_not_configured(self, post):
        self.assertFalse(self.admin.get(self.url).json()["configured"])
        self.admin.post(self.url, "{}", content_type="application/json")
        post.assert_not_called()


@override_settings(**ON, CHANNEL_AUTOPOST=True, CHANNEL_AUTOPOST_DAYS=2)
class AutopostTest(TestCase):
    def setUp(self):
        cache.clear()
        self.new = [_prop(title=f"Новий {n}") for n in range(4)]
        old = _prop(title="Старий")
        Property.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=5))
        _prop(title="Архів", is_archived=True)

    def _run(self):
        with patch("channel.management.commands.channel_autopost.time.sleep"):
            call_command("channel_autopost", "--limit", "3", stdout=StringIO(), stderr=StringIO())

    @patch(SEND)
    def test_posts_new_once_with_limit(self, post):
        post.return_value = _tg_ok()
        self._run()
        self.assertEqual(post.call_count, 3)
        self._run()
        self.assertEqual(post.call_count, 4)
        self._run()
        self.assertEqual(post.call_count, 4)  # nothing new, old and archived objects never go out
        self.assertEqual(set(ChannelPost.objects.values_list("property_id", flat=True)), {p.pk for p in self.new})
        self.assertTrue(all(ChannelPost.objects.values_list("auto", flat=True)))

    @override_settings(CHANNEL_AUTOPOST=False)
    @patch(SEND)
    def test_off_by_default(self, post):
        self._run()
        post.assert_not_called()


@override_settings(SITE_DESIGN="carpaty")
class ObjectPagePanelTest(TestCase):
    def test_panel_only_for_staff(self):
        cache.clear()
        prop = _prop(slug="budynok-panel")
        page = reverse("property_detail", kwargs={"slug": prop.slug})
        self.assertNotContains(Client().get(page), 'id="o-channel"')
        staff = get_user_model().objects.create_user(username="admin2", email="b@example.com", password="x-Test-12345")
        staff.is_staff = True
        staff.save()
        admin = Client()
        admin.force_login(staff)
        self.assertContains(admin.get(page), 'id="o-channel"')
