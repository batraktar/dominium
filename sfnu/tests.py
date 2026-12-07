from datetime import date
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse

from .models import Member
from .registry import lookup, short_name

URL = "/api/admin/sfnu/"
MEMBERS = [
    {"id": "3082", "fio": "Кепіч Андрій Іванович", "kod": "2838", "sertifikat": "2737", "gorod": "Хуст",
     "name_AN": "DOMINIUM", "posada": "Директор", "phones": "secret"},
    {"id": "3160", "fio": "Шестак Тетяна Олександрівна ", "kod": "2879", "sertifikat": "-", "gorod": "Іршава",
     "name_AN": "-", "posada": "-"},
]
CERTS = [{"id": "3082", "fio": "Кепіч Андрій Іванович", "kod": "2838", "sertifikat": "2737", "data_yes": "2028-09-12"}]


def fake_rows(name):
    return {"members": MEMBERS, "certs": CERTS}[name]


@patch("sfnu.registry._rows", side_effect=fake_rows)
class RegistryLookupTests(TestCase):
    def test_finds_by_membership_or_certificate_number(self, _rows):
        by_kod, by_cert = lookup("2838"), lookup("2737")
        self.assertEqual(by_kod, by_cert)
        self.assertEqual(by_kod["register_id"], "3082")
        self.assertEqual(by_kod["full_name"], "Андрій Кепіч")
        self.assertEqual(by_kod["fdmu_valid_to"], date(2028, 9, 12))
        self.assertNotIn("phones", by_kod)

    def test_member_without_certificate_and_unknown_number(self, _rows):
        found = lookup("2879")
        self.assertEqual((found["full_name"], found["fdmu_no"], found["city"]), ("Тетяна Шестак", "", "Іршава"))
        self.assertIsNone(lookup("9999"))

    def test_short_name(self, _rows):
        self.assertEqual(short_name("Рацин Олександр Михайлович"), "Олександр Рацин")


@override_settings(SITE_DESIGN="carpaty")
class AdminApiTests(TestCase):
    def setUp(self):
        cache.clear()
        User = get_user_model()
        self.staff = User.objects.create_user(username="sfnu-staff", email="s@example.test", password="x", is_staff=True)
        self.visitor = User.objects.create_user(username="sfnu-visitor", email="v@example.test", password="x")

    def post(self, body):
        return self.client.post(URL, body, content_type="application/json")

    def test_seeded_and_staff_only(self):
        self.assertEqual(list(Member.objects.values_list("sfnu_no", flat=True)), ["2838", "2880"])
        self.assertEqual(self.client.get(URL).status_code, 403)
        self.client.force_login(self.visitor)
        self.assertEqual(self.post({"action": "delete", "id": 1}).status_code, 403)
        self.assertEqual(Member.objects.count(), 2)

    @patch("sfnu.registry._rows", side_effect=fake_rows)
    def test_lookup_then_add_shows_on_home(self, _rows):
        self.client.force_login(self.staff)
        found = self.client.get(URL + "lookup/?n=2879").json()["found"]
        self.assertEqual(found["url"], "https://sfnu.ua/?rieltor=3160")
        self.assertIsNone(found["exists_id"])
        member = {k: found[k] for k in ("full_name", "sfnu_no", "register_id", "fdmu_no", "fdmu_valid_to")}
        r = self.post({"action": "save", "checked": True, "member": {**member, "role": "агент"}})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()["members"]), 3)
        self.assertEqual(self.post({"action": "save", "member": member}).status_code, 400)  # same number twice
        self.client.logout()
        cache.clear()
        page = self.client.get(reverse("start_page")).content.decode()
        self.assertIn("https://sfnu.ua/?rieltor=3160", page)
        self.assertIn("Члени Спілки в нашій команді · 3", page)

    def test_edit_hide_reorder_delete(self):
        self.client.force_login(self.staff)
        andriy, olek = Member.objects.all()
        body = {"id": olek.id, "full_name": "Олександр Рацин", "role": "старший агент", "sfnu_no": "2880",
                "register_id": "3161", "visible": False}
        self.assertEqual(self.post({"action": "save", "member": body}).status_code, 200)
        olek.refresh_from_db()
        self.assertEqual((olek.role, olek.visible), ("старший агент", False))
        self.assertEqual(self.post({"action": "save", "member": {**body, "register_id": "abc"}}).status_code, 400)
        self.post({"action": "order", "ids": [olek.id, andriy.id]})
        olek.refresh_from_db()
        self.assertEqual(olek.order, 10)
        self.post({"action": "delete", "id": olek.id})
        self.assertEqual(Member.objects.count(), 1)

    def test_card_hidden_without_director_certificate(self):
        Member.objects.update(is_director=False)
        cache.clear()
        page = self.client.get(reverse("start_page")).content.decode()
        self.assertNotIn("Сертифіковано", page)

    @patch("sfnu.registry._rows", side_effect=fake_rows)
    def test_lookup_errors(self, _rows):
        self.client.force_login(self.staff)
        self.assertEqual(self.client.get(URL + "lookup/?n=abc").status_code, 400)
        self.assertEqual(self.client.get(URL + "lookup/?n=9999").status_code, 404)
