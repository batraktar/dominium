from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

GOOD = "Karpaty-gory-2026"


class PasswordPageTests(TestCase):
    """A Google account sets a password, then signs in with email; the page asks a guest to sign in."""

    def setUp(self):
        self.url = reverse("account_password")

    def test_guest_is_sent_to_sign_in(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 302)
        self.assertIn("login=1", response["Location"])

    def test_google_account_sets_password_and_signs_in_with_email(self):
        user = get_user_model().objects.create_user("g", "g@example.com", None)
        user.set_unusable_password(); user.save()
        self.client.force_login(user)
        page = self.client.get(self.url)
        self.assertContains(page, "Задати пароль")
        self.assertNotContains(page, "old_password")
        done = self.client.post(self.url, {"new_password1": GOOD, "new_password2": GOOD, "next": "/likes/"})
        self.assertRedirects(done, "/likes/", fetch_redirect_response=False)
        self.client.logout()
        signed = self.client.post(reverse("login"), {"email": "g@example.com", "password": GOOD, "next": "/"})
        self.assertEqual(signed.status_code, 302)
        self.assertEqual(int(self.client.session["_auth_user_id"]), user.pk)

    def test_change_needs_the_old_password(self):
        user = get_user_model().objects.create_user("p", "p@example.com", GOOD)
        self.client.force_login(user)
        bad = self.client.post(self.url, {"old_password": "wrong-one-1", "new_password1": GOOD + "x", "new_password2": GOOD + "x"})
        self.assertEqual(bad.status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.check_password(GOOD))

    def test_next_cannot_leave_the_site(self):
        user = get_user_model().objects.create_user("n", "n@example.com", None)
        user.set_unusable_password(); user.save()
        self.client.force_login(user)
        done = self.client.post(self.url, {"new_password1": GOOD, "new_password2": GOOD, "next": "https://evil.example/"})
        self.assertRedirects(done, "/", fetch_redirect_response=False)
