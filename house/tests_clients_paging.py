from django.contrib.auth import get_user_model
from django.test import TestCase

from house.models import Client


class ClientsListPagingTests(TestCase):
    def setUp(self):
        staff = get_user_model().objects.create_user("staff", password="x", is_staff=True)
        self.client.force_login(staff)
        Client.objects.bulk_create(Client(crm_id=i, name=f"c{i}") for i in range(1, 206))

    def test_count_is_full_total_not_page_length(self):
        data = self.client.get("/api/clients/").json()
        self.assertEqual(len(data["results"]), 200)
        self.assertEqual(data["count"], 205)

    def test_second_page_returns_the_rest(self):
        data = self.client.get("/api/clients/?page=2").json()
        self.assertEqual(len(data["results"]), 5)
        self.assertEqual(data["page"], 2)

    def test_bad_paging_params_fall_back(self):
        data = self.client.get("/api/clients/?page=abc&page_size=-4").json()
        self.assertEqual(data["page"], 1)
        self.assertEqual(data["page_size"], 1)
