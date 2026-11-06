import json
import uuid

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse

from house.models import ExternalProperty, Property


def _property(**kwargs):
    defaults = {
        "title": "Тестовий обʼєкт",
        "address": "Ужгород",
        "price": 100000,
        "area": 80,
        "rooms": 3,
    }
    defaults.update(kwargs)
    return Property.objects.create(**defaults)


class PublicVisibilityTests(TestCase):
    def setUp(self):
        self.own = _property(title="Власний обʼєкт")
        self.tagged = _property(title="CRM з тегом", external_source="realtsoft")
        ExternalProperty.objects.create(
            crm_property_id=101, property=self.tagged,
            source="realtsoft", is_import_eligible=True,
            raw_data={"tags_cache": "реклама"},
        )
        self.untagged = _property(title="CRM без тегу", external_source="realtsoft")
        ExternalProperty.objects.create(
            crm_property_id=102, property=self.untagged,
            source="realtsoft", is_import_eligible=False,
            raw_data={"tags_cache": "інше"},
        )
        self.archived = _property(title="Архівний", is_archived=True)
        user_model = get_user_model()
        self.staff = user_model.objects.create_user(
            username="staff-vis", email="staff-vis@example.com",
            password="Vis!Test123", is_staff=True,
        )

    def test_by_slug_hides_untagged_and_archived_from_anonymous(self):
        for prop in (self.untagged, self.archived):
            response = self.client.get(
                reverse("house_api:property_by_slug", args=[prop.slug])
            )
            self.assertEqual(response.status_code, 404, prop.slug)

    def test_by_slug_shows_own_and_tagged(self):
        for prop in (self.own, self.tagged):
            response = self.client.get(
                reverse("house_api:property_by_slug", args=[prop.slug])
            )
            self.assertEqual(response.status_code, 200, prop.slug)

    def test_by_slug_allows_staff_preview_of_untagged(self):
        self.client.force_login(self.staff)
        response = self.client.get(
            reverse("house_api:property_by_slug", args=[self.untagged.slug])
        )
        self.assertEqual(response.status_code, 200)

    def test_spa_detail_hides_untagged_from_anonymous(self):
        response = self.client.get(
            reverse("property_detail", args=[self.untagged.slug])
        )
        self.assertEqual(response.status_code, 404)
        response = self.client.get(
            reverse("property_detail", args=[self.tagged.slug])
        )
        self.assertEqual(response.status_code, 200)


@override_settings(CRM_WEBHOOK_SECRET="wh-" + "test-key")
class CrmWebhookTests(TestCase):
    def payload(self, **data):
        base = {
            "id": 555,
            "deal": 1,
            "realty_type": 1,
            "name": "Тестовий будинок, Ужгород",
            "price": 50000,
        }
        base.update(data)
        return {"event": "estate.created", "data": base}

    def post(self, payload, secret="wh-" + "test-key"):
        return self.client.post(
            reverse("house_api:crm_webhook"),
            json.dumps(payload),
            content_type="application/json",
            HTTP_X_CRM_WEBHOOK_SECRET=secret,
        )

    def test_webhook_rejects_missing_or_wrong_secret(self):
        self.assertEqual(self.post(self.payload(), secret="").status_code, 403)
        self.assertEqual(self.post(self.payload(), secret="wrong-" + "key").status_code, 403)
        self.assertEqual(Property.objects.count(), 0)

    def test_webhook_created_without_tag_stays_hidden(self):
        response = self.post(self.payload(tags_cache="інше"))
        self.assertEqual(response.status_code, 200)
        prop = Property.objects.get(external_id="555")
        self.assertTrue(prop.is_archived)
        ext = prop.external_sources.get(source="realtsoft")
        self.assertFalse(ext.is_import_eligible)

    def test_webhook_created_with_tag_is_public(self):
        response = self.post(self.payload(tags_cache="Пульч, реклама"))
        self.assertEqual(response.status_code, 200)
        prop = Property.objects.get(external_id="555")
        self.assertFalse(prop.is_archived)
        ext = prop.external_sources.get(source="realtsoft")
        self.assertTrue(ext.is_import_eligible)

    def test_webhook_update_removing_tag_hides_object(self):
        self.post(self.payload(tags_cache="реклама"))
        payload = self.payload(tags_cache="інше")
        payload["event"] = "estate.updated"
        self.post(payload)
        prop = Property.objects.get(external_id="555")
        self.assertTrue(prop.is_archived)
        self.assertFalse(
            prop.external_sources.get(source="realtsoft").is_import_eligible
        )
