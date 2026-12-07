from datetime import date

from django.core.cache import cache
from django.test import TestCase, override_settings

from dominium_backend.season import current_season

SNOW = 'type="module" src="/static/carpaty/js/snow/mount.js'


class SeasonTests(TestCase):
    def setUp(self):
        cache.clear()

    @override_settings(SITE_SEASON="auto")
    def test_auto_is_winter_only_in_winter(self):
        self.assertEqual(current_season(date(2026, 12, 7)), "winter")
        self.assertEqual(current_season(date(2027, 2, 28)), "winter")
        self.assertEqual(current_season(date(2027, 3, 1)), "")

    @override_settings(SITE_SEASON="off")
    def test_off(self):
        self.assertEqual(current_season(date(2026, 12, 7)), "")

    @override_settings(SITE_DESIGN="carpaty", SITE_SEASON="winter")
    def test_snow_script_on_carpaty_home(self):
        html = self.client.get("/").content.decode()
        self.assertIn(SNOW, html)
        self.assertNotIn("b-night", html)
        self.assertNotIn("daynight", html)

    @override_settings(SITE_DESIGN="carpaty", SITE_SEASON="off")
    def test_no_snow_when_off(self):
        self.assertNotIn(SNOW, self.client.get("/").content.decode())
