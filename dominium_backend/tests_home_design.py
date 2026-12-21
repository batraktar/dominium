from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse

from house.models import Property


class HomeDesignSwitchTests(TestCase):
    """The classic homepage stays the default and the fallback; «Карпати» is one env value."""

    def setUp(self):
        cache.clear()  # the homepage and the site data are cached

    def test_default_is_classic(self):
        response = self.client.get(reverse("start_page"))
        self.assertEqual(response.status_code, 200)
        self.assertTemplateUsed(response, "home_classic.html")

    @override_settings(SITE_DESIGN="nope")
    def test_unknown_design_falls_back_to_classic(self):
        self.assertTemplateUsed(self.client.get(reverse("start_page")), "home_classic.html")

    @override_settings(SITE_DESIGN="carpaty")
    def test_carpaty_home(self):
        response = self.client.get(reverse("start_page"))
        self.assertTemplateUsed(response, "carpaty/home.html")
        self.assertContains(response, "Уся нерухомість Закарпаття")

    def test_visitor_cannot_preview_other_design(self):
        response = self.client.get(reverse("start_page"), {"design": "carpaty"})
        self.assertTemplateUsed(response, "home_classic.html")

    def test_staff_preview_is_remembered(self):
        staff = get_user_model().objects.create_user("staff", "s@example.com", "pw-12345678", is_staff=True)
        self.client.force_login(staff)
        self.assertTemplateUsed(self.client.get(reverse("start_page"), {"design": "carpaty"}), "carpaty/home.html")
        cache.clear()
        self.assertTemplateUsed(self.client.get(reverse("start_page")), "carpaty/home.html")
        cache.clear()
        self.assertTemplateUsed(self.client.get(reverse("start_page"), {"design": "classic"}), "home_classic.html")


@override_settings(SITE_DESIGN="carpaty")
class CarpatyPagesTests(TestCase):
    def setUp(self):
        cache.clear()
        self.prop = Property.objects.create(
            title='Будинок <script>x</script> "у Хусті"', description="<p>Перший абзац.</p><p>Другий <b>рядок</b>.</p>",
            address="Хуст", price=Decimal("85000"), area=120, rooms=4, slug="budynok-u-khusti",
        )
        self.hidden = Property.objects.create(title="Архів", address="Ужгород", price=Decimal("1"), area=50, rooms=1,
                                              slug="arkhiv", is_archived=True)

    def test_search_and_object_use_carpaty(self):
        self.assertTemplateUsed(self.client.get(reverse("property_search")), "carpaty/search.html")
        response = self.client.get(reverse("property_detail", kwargs={"slug": self.prop.slug}))
        self.assertTemplateUsed(response, "carpaty/object.html")
        self.assertContains(response, f'data-object-id="{self.prop.id}"')
        self.assertNotContains(response, "<script>x</script>")

    def test_conveniences_are_wired(self):
        search = self.client.get(reverse("property_search"))
        self.assertContains(search, 'id="s-recent"')
        self.assertContains(search, 'class="skip" href="#content"')
        self.assertContains(search, 'carpaty/css/ux.css')
        self.assertContains(search, 'aria-label="Подзвонити: +38 077 003 21 21"')
        home = self.client.get(reverse("start_page"))
        self.assertContains(home, 'id="b-recent"')
        self.assertContains(home, 'carpaty/js/recent-home.js')

    def test_only_zakarpattia_landings_use_carpaty(self):
        self.assertTemplateUsed(self.client.get(reverse("city_landing", args=["khust"])), "carpaty/search.html")
        self.assertTemplateUsed(self.client.get(reverse("region_landing", args=["zakarpattia"])), "carpaty/search.html")
        self.assertTemplateUsed(self.client.get(reverse("region_landing", args=["lviv"])), "react_spa.html")

    def test_archived_object_is_404(self):
        self.assertEqual(self.client.get(reverse("property_detail", kwargs={"slug": "arkhiv"})).status_code, 404)
        self.assertEqual(self.client.get(f"/site-data/obj/{self.hidden.id}.json").status_code, 404)

    def test_dead_links_get_the_carpaty_404(self):
        gone = self.client.get(reverse("property_detail", kwargs={"slug": "no-such-object"}))
        self.assertTemplateUsed(gone, "carpaty/404.html")
        self.assertContains(gone, "уже зняли з сайту", status_code=404)
        other = self.client.get("/no-such-page/")
        self.assertContains(other, "Такої сторінки немає", status_code=404)
        self.assertEqual(other["X-Robots-Tag"], "noindex, nofollow")

    def test_site_data_lists_only_public_and_is_safe(self):
        rows = self.client.get("/site-data/objects.json").json()
        self.assertEqual([r["id"] for r in rows], [self.prop.id])
        self.assertNotIn("<", rows[0]["t"])
        detail = self.client.get(f"/site-data/obj/{self.prop.id}.json").json()
        self.assertEqual(detail["desc"][0], "Перший абзац.")
        self.assertTrue(all("<" not in p for p in detail["desc"]))

    def test_unknown_payload_is_404(self):
        self.assertEqual(self.client.get("/site-data/secret.json").status_code, 404)


class FaviconTests(TestCase):
    """Google shows the site icon in a small circle: every icon file must be a square image."""

    def test_icon_files_are_square(self):
        import struct
        from pathlib import Path

        from django.conf import settings

        names = ["base/assets/img/favicon-16x16.png", "base/assets/img/favicon-32x32.png",
                 "base/assets/img/apple-touch-icon.png", "carpaty/img/icon-48.png",
                 "carpaty/img/icon-96.png", "carpaty/img/icon-192.png", "carpaty/img/icon-512.png"]
        for name in names:
            head = (Path(settings.BASE_DIR) / "static" / name).read_bytes()[:24]
            width, height = struct.unpack(">II", head[16:24])
            self.assertEqual(width, height, name)

    @override_settings(SITE_DESIGN="carpaty")
    def test_carpaty_pages_link_large_icons(self):
        cache.clear()
        response = self.client.get(reverse("start_page"))
        self.assertContains(response, "carpaty/img/icon-192.png")
        self.assertContains(response, "site.webmanifest")


class SearchActionSchemaTests(TestCase):
    def test_target_keeps_literal_placeholder(self):
        from django.test import RequestFactory
        from dominium_backend.views.common import website_schema

        target = website_schema(RequestFactory().get("/"))["potentialAction"]["target"]
        self.assertTrue(target.endswith("/search/?q={search_term_string}"), target)
        self.assertNotIn("%7B", target)
