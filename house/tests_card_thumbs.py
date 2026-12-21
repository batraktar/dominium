import os
import shutil
import tempfile
from pathlib import Path
from types import SimpleNamespace

from django.test import SimpleTestCase, override_settings
from PIL import Image

from house.services import card_thumbs


class CardThumbTests(SimpleTestCase):
    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.media, True)
        override = override_settings(MEDIA_ROOT=self.media, MEDIA_URL="/media/")
        override.enable()
        self.addCleanup(override.disable)
        self.name = "property_images/crm_1_0.webp"
        path = Path(self.media) / self.name
        path.parent.mkdir(parents=True)
        Image.new("RGB", (1280, 960), (120, 140, 150)).save(path, "WEBP")
        self.field = SimpleNamespace(name=self.name, url=f"/media/{self.name}")

    def test_without_copy_the_card_keeps_the_original(self):
        self.assertEqual(card_thumbs.card_url(self.field), "/media/property_images/crm_1_0.webp")

    def test_copy_is_560_wide_webp_and_used_by_the_card(self):
        self.assertTrue(card_thumbs.make_thumb(self.name))
        thumb = card_thumbs.thumb_path(self.name)
        with Image.open(thumb) as img:
            self.assertEqual((img.format, img.width, img.height), ("WEBP", 560, 420))
        self.assertEqual(card_thumbs.card_url(self.field), "/media/thumbs/w560/property_images/crm_1_0.webp")
        self.assertFalse(card_thumbs.make_thumb(self.name), "a fresh copy is not written again")

    def test_stale_copy_is_ignored_until_rewritten(self):
        card_thumbs.make_thumb(self.name)
        thumb = card_thumbs.thumb_path(self.name)
        old = thumb.stat().st_mtime - 100
        os.utime(thumb, (old, old))
        self.assertEqual(card_thumbs.card_url(self.field), self.field.url)
        self.assertTrue(card_thumbs.make_thumb(self.name))
        self.assertNotEqual(card_thumbs.card_url(self.field), self.field.url)

    def test_small_and_missing_originals(self):
        small = "property_images/s.png"
        Image.new("RGB", (300, 200)).save(Path(self.media) / small, "PNG")
        self.assertTrue(card_thumbs.make_thumb(small))
        with Image.open(card_thumbs.thumb_path(small)) as img:
            self.assertEqual(img.size, (300, 200), "never upscaled")
        self.assertFalse(card_thumbs.make_thumb("property_images/none.webp"))
        self.assertEqual(card_thumbs.card_url(None), "")


class ListingsCarryThumbTests(SimpleTestCase):
    def test_home_strip_rows_keep_full_photo_and_small_copy(self):
        from house.services.site_data import build_listings

        row = {"id": 1, "img": "/media/a.webp", "th": "/media/thumbs/w560/a.webp", "city": "Хуст", "a": "Хуст",
               "p": 1000.0, "m": 50, "rm": 2, "k": "Будинок", "u": "/property/a/", "t": "Будинок", "d": "Продаж"}
        out = build_listings([row])
        self.assertEqual((out[0]["img"], out[0]["th"]), ("/media/a.webp", "/media/thumbs/w560/a.webp"))
