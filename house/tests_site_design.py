import io
import shutil
import tempfile
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image

from house.services import site_design
from house.services.svg_clean import UnsafeSvg, clean_svg

FAKE_MARKET = {"market": {"cities": [
    {"name": "Хуст", "n": 45, "lat": 48.17, "lng": 23.29, "ppm": 600, "ppm_n": 12},
    {"name": "Тячів", "n": 18, "lat": 48.01, "lng": 23.57, "ppm": 500, "ppm_n": 6},
]}}


def _fresh_market():
    cities = [dict(c) for c in FAKE_MARKET["market"]["cities"]]
    site_design.apply_ppm(cities)
    return {"market": {"cities": cities}}


@mock.patch("dominium_backend.views.site_data.payloads", side_effect=_fresh_market)
class CityPpmApiTests(TestCase):
    def setUp(self):
        self.client.force_login(get_user_model().objects.create_user("s", password="x", is_staff=True))

    def test_hand_price_replaces_median_and_reset_brings_it_back(self, _p):
        rows = self.client.post("/api/site-design/ppm/", {"city": "Хуст", "ppm": 650}, content_type="application/json").json()["results"]
        hust = next(r for r in rows if r["name"] == "Хуст")
        self.assertEqual((hust["hand"], hust["auto"]), (650, 600))
        rows = self.client.post("/api/site-design/ppm/", {"city": "Хуст", "ppm": None}, content_type="application/json").json()["results"]
        hust = next(r for r in rows if r["name"] == "Хуст")
        self.assertEqual((hust["hand"], hust["auto"]), (None, 600))

    def test_rejects_unknown_city_and_bad_price(self, _p):
        self.assertEqual(self.client.post("/api/site-design/ppm/", {"city": "Нема", "ppm": 5}, content_type="application/json").status_code, 400)
        self.assertEqual(self.client.post("/api/site-design/ppm/", {"city": "Хуст", "ppm": 0}, content_type="application/json").status_code, 400)
        self.assertEqual(self.client.post("/api/site-design/ppm/", {"city": "Хуст", "ppm": "abc"}, content_type="application/json").status_code, 400)

    def test_staff_only(self, _p):
        self.client.logout()
        self.assertEqual(self.client.get("/api/site-design/ppm/").status_code, 403)
        self.assertEqual(self.client.get("/api/site-design/marquee/").status_code, 403)


class ApplyPpmTests(TestCase):
    def test_market_cities_carry_hand_price(self):
        site_design.set_ppm("Хуст", 700)
        cities = [{"name": "Хуст", "ppm": 600, "ppm_n": 12}, {"name": "Тячів", "ppm": 500, "ppm_n": 6}]
        site_design.apply_ppm(cities)
        self.assertEqual(cities[0], {"name": "Хуст", "ppm": 700, "ppm_auto": 600, "ppm_hand": True, "ppm_n": 12})
        self.assertNotIn("ppm_hand", cities[1])


class MarqueeApiTests(TestCase):
    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.media, True)
        override = override_settings(MEDIA_ROOT=self.media)
        override.enable()
        self.addCleanup(override.disable)
        self.client.force_login(get_user_model().objects.create_user("s", password="x", is_staff=True))

    def _png(self):
        buf = io.BytesIO()
        Image.new("RGBA", (8, 8), (200, 160, 120, 255)).save(buf, "PNG")
        return SimpleUploadedFile("leaf.png", buf.getvalue(), content_type="image/png")

    def test_upload_png_and_svg_then_delete(self):
        data = self.client.post("/api/site-design/marquee/", {"file": self._png()}).json()
        self.assertEqual(len(data["icons"]), 1)
        svg = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>alert(1)</script><path d="M0 0h10v10z" onload="x()"/></svg>'
        data = self.client.post("/api/site-design/marquee/", {"file": SimpleUploadedFile("m.svg", svg, content_type="image/svg+xml")}).json()
        self.assertEqual(len(data["icons"]), 2)
        self.assertEqual(site_design.public_marquee()["icons"], [i["url"] for i in data["icons"]])
        data = self.client.delete(f"/api/site-design/marquee/{data['icons'][0]['id']}/").json()
        self.assertEqual(len(data["icons"]), 1)

    def test_rejects_other_formats_and_fake_png(self):
        fake = SimpleUploadedFile("x.png", b"not a png", content_type="image/png")
        self.assertEqual(self.client.post("/api/site-design/marquee/", {"file": fake}).status_code, 400)
        gif = SimpleUploadedFile("x.gif", b"GIF89a", content_type="image/gif")
        self.assertEqual(self.client.post("/api/site-design/marquee/", {"file": gif}).status_code, 400)

    def test_speed_is_clamped(self):
        self.assertEqual(self.client.post("/api/site-design/marquee/", {"speed": 9999}, content_type="application/json").json()["speed"], 240)
        self.assertEqual(self.client.post("/api/site-design/marquee/", {"speed": "fast"}, content_type="application/json").status_code, 400)


class CleanSvgTests(TestCase):
    def test_strips_scripts_handlers_and_foreign_links(self):
        out = clean_svg(b'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">'
                        b'<script>alert(1)</script><foreignObject><p>x</p></foreignObject>'
                        b'<a href="javascript:x()"><path d="M0 0"/></a>'
                        b'<use xlink:href="https://evil.example/x.svg#a"/><rect width="2" onclick="x()" style="fill:url(https://e.x)"/></svg>').decode()
        for bad in ("script", "foreignObject", "javascript", "evil.example", "onclick", "url(https"):
            self.assertNotIn(bad, out)
        self.assertIn("<rect", out)

    def test_refuses_doctype_and_non_svg(self):
        with self.assertRaises(UnsafeSvg):
            clean_svg(b'<!DOCTYPE svg [<!ENTITY a "b">]><svg xmlns="http://www.w3.org/2000/svg"/>')
        with self.assertRaises(UnsafeSvg):
            clean_svg(b"<html><body/></html>")
