from datetime import date

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings

from .models import SnowSettings

SNOW_TAG = 'type="module" src="/static/carpaty/js/snow/mount.js'
URL = "/api/admin/snow/"


class SnowModelTests(TestCase):
    def test_auto_is_winter_only(self):
        cfg = SnowSettings.load()
        self.assertTrue(cfg.active(date(2026, 12, 7)))
        self.assertTrue(cfg.active(date(2027, 2, 28)))
        self.assertFalse(cfg.active(date(2027, 3, 1)))

    def test_modes(self):
        cfg = SnowSettings(mode="winter")
        self.assertTrue(cfg.active(date(2027, 7, 1)))
        cfg.mode = "off"
        self.assertFalse(cfg.active(date(2026, 12, 7)))


class SnowAdminApiTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.staff = User.objects.create_user(username="snow-staff", email="snow@example.test", password="x", is_staff=True)
        self.visitor = User.objects.create_user(username="snow-visitor", email="v@example.test", password="x")

    def post(self, body):
        return self.client.post(URL, body, content_type="application/json")

    def test_staff_only(self):
        self.assertEqual(self.client.get(URL).status_code, 403)
        self.client.force_login(self.visitor)
        self.assertEqual(self.post({"amount": 200}).status_code, 403)
        self.assertEqual(SnowSettings.load().amount, 100)

    def test_save_and_read(self):
        self.client.force_login(self.staff)
        data = self.post({"amount": 250, "speed": 60, "look": "crystals", "color": "#E4F3FF", "shake": False, "mode": "winter"}).json()
        s = data["settings"]
        self.assertEqual((s["amount"], s["speed"], s["look"], s["color"], s["shake"], s["mode"]), (250, 60, "crystals", "#e4f3ff", False, "winter"))
        self.assertEqual(self.client.get(URL).json()["settings"]["amount"], 250)
        self.assertIn("amount", data["limits"])

    def test_rejects_bad_values(self):
        self.client.force_login(self.staff)
        for body in ({"amount": 5000}, {"speed": "fast"}, {"look": "hearts"}, {"color": "red"}, {"mode": "summer"}):
            self.assertEqual(self.post(body).status_code, 400, body)
        self.assertEqual(SnowSettings.load().amount, 100)

    def test_reset(self):
        self.client.force_login(self.staff)
        self.post({"amount": 300, "look": "mix", "near": False})
        s = self.post({"reset": True}).json()["settings"]
        self.assertEqual((s["amount"], s["look"], s["near"]), (100, "dots", True))


class SnowSiteTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_public_config(self):
        SnowSettings.objects.update_or_create(pk=1, defaults={"mode": "off", "amount": 180})
        data = self.client.get("/api/site/snow/").json()
        self.assertFalse(data["active"])
        self.assertEqual(data["amount"], 180)
        self.assertNotIn("mode", data)
        SnowSettings.objects.filter(pk=1).update(mode="winter")
        self.assertTrue(self.client.get("/api/site/snow/").json()["active"])

    @override_settings(SITE_DESIGN="carpaty", SITE_SEASON="auto")
    def test_script_on_carpaty_home_without_evening(self):
        html = self.client.get("/").content.decode()
        self.assertIn(SNOW_TAG, html)
        self.assertNotIn("b-night", html)

    @override_settings(SITE_DESIGN="carpaty", SITE_SEASON="off")
    def test_emergency_switch(self):
        self.assertNotIn(SNOW_TAG, self.client.get("/").content.decode())

    @override_settings(SITE_DESIGN="carpaty")
    def test_only_preview_may_be_framed_by_us(self):
        self.assertEqual(self.client.get("/?snowpreview=1")["X-Frame-Options"], "SAMEORIGIN")
        self.assertNotEqual(self.client.get("/").get("X-Frame-Options"), "SAMEORIGIN")
