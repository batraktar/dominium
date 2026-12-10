from unittest import mock

from django.core.management import call_command
from django.test import TestCase, override_settings

from house.management.commands.indexnow_ping import collect

KEY = "0123456789abcdef0123456789abcdef"


class IndexNowKeyTests(TestCase):
    @override_settings(INDEXNOW_KEY=KEY)
    def test_key_file_served(self):
        response = self.client.get(f"/{KEY}.txt")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content.decode(), KEY)

    @override_settings(INDEXNOW_KEY=KEY)
    def test_wrong_key_404(self):
        self.assertEqual(self.client.get("/" + "f" * 32 + ".txt").status_code, 404)

    @override_settings(INDEXNOW_KEY="")
    def test_no_key_404(self):
        self.assertEqual(self.client.get(f"/{KEY}.txt").status_code, 404)


class IndexNowPingTests(TestCase):
    def test_nothing_new_sends_nothing(self):
        self.assertEqual(collect(1), [])

    def test_all_has_static_pages(self):
        urls = collect(None)
        self.assertTrue(urls[0].endswith("/"))
        self.assertTrue(any(u.endswith("/search/") for u in urls))

    @override_settings(INDEXNOW_KEY=KEY)
    def test_post_body(self):
        with mock.patch("house.management.commands.indexnow_ping.requests.post") as post:
            post.return_value.status_code = 200
            call_command("indexnow_ping", "--all")
        body = post.call_args.kwargs["json"]
        self.assertEqual(body["key"], KEY)
        self.assertTrue(body["keyLocation"].endswith(f"/{KEY}.txt"))
        self.assertIn("urlList", body)


@override_settings(SITE_DESIGN="carpaty")
class ObjectBotButtonTests(TestCase):
    def setUp(self):
        from decimal import Decimal

        from django.core.cache import cache

        from house.models import Property

        cache.clear()
        self.prop = Property.objects.create(title="Будинок у Хусті", address="Хуст", price=Decimal("85000"),
                                            area=120, rooms=4, slug="budynok-bot")

    def _page(self):
        return self.client.get(f"/property/{self.prop.slug}/")

    @override_settings(TELEGRAM_CLIENT_BOT_USERNAME="@dominium_realty_agency_bot")
    def test_button_opens_bot_with_object(self):
        self.assertContains(self._page(), f'href="https://t.me/dominium_realty_agency_bot?start=p{self.prop.id}"')

    @override_settings(TELEGRAM_CLIENT_BOT_USERNAME="")
    def test_no_bot_no_button(self):
        self.assertNotContains(self._page(), 'class="o-tg"')
