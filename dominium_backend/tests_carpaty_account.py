from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse


@override_settings(SITE_DESIGN="carpaty")
class CarpatyTopbarTests(TestCase):
    """The «Карпати» top bar: sign-in for a guest, «Обране» for all, «Адмінка» only for staff."""

    def setUp(self):
        cache.clear()
        self.url = reverse("property_search")

    def test_guest_sees_sign_in_and_no_admin(self):
        response = self.client.get(self.url)
        self.assertContains(response, 'id="login-dlg"')
        self.assertContains(response, "data-open-login")
        self.assertContains(response, 'class="nav-fav"')
        self.assertNotContains(response, 'class="nav-admin"')

    def test_user_sees_sign_out_and_no_admin(self):
        user = get_user_model().objects.create_user("plain", "p@example.com", "pw-12345678")
        self.client.force_login(user)
        response = self.client.get(self.url)
        self.assertContains(response, 'class="nav-out"')
        self.assertNotContains(response, 'class="nav-admin"')

    def test_staff_sees_admin_link(self):
        staff = get_user_model().objects.create_user("staff", "s@example.com", "pw-12345678", is_staff=True)
        self.client.force_login(staff)
        response = self.client.get(self.url)
        self.assertContains(response, f'href="{reverse("property_api_admin")}" class="nav-admin"')
