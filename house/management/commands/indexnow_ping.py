"""Tells IndexNow engines (Bing and partners) about new objects, so they are crawled in hours, not weeks.

Usage: manage.py indexnow_ping [--days 1] [--all] [--dry-run]
"""
from __future__ import annotations

from datetime import timedelta

import requests
from django.conf import settings
from django.core.management.base import BaseCommand
from django.urls import reverse
from django.utils import timezone

from channel.compose import site_url
from house.services.crm_import_policy import public_properties_queryset

ENDPOINT = "https://api.indexnow.org/indexnow"
STATIC = ("start_page", "property_search", "article_list")


def collect(days: int | None) -> list[str]:
    queryset = public_properties_queryset()
    if days is not None:
        queryset = queryset.filter(created_at__gte=timezone.now() - timedelta(days=days))
    urls = [site_url(obj.get_absolute_url()) for obj in queryset.order_by("-created_at")]
    if urls or days is None:
        urls = [site_url(reverse(name)) for name in STATIC] + urls
    return urls[:10000]


class Command(BaseCommand):
    help = "Submit new object URLs to IndexNow."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=1)
        parser.add_argument("--all", action="store_true", help="every public object, once after setup")
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **opts):
        key = str(getattr(settings, "INDEXNOW_KEY", "") or "").strip()
        urls = collect(None if opts["all"] else opts["days"])
        if not urls:
            self.stdout.write("IndexNow: нових адрес немає")
            return
        if opts["dry_run"] or not key:
            reason = "dry-run" if opts["dry_run"] else "INDEXNOW_KEY порожній"
            self.stdout.write(f"IndexNow ({reason}): {len(urls)} адрес, перша {urls[0]}")
            return
        host = site_url("/").split("//", 1)[1].strip("/")
        body = {"host": host, "key": key, "keyLocation": site_url(f"/{key}.txt"), "urlList": urls}
        try:
            response = requests.post(ENDPOINT, json=body, timeout=30)
        except requests.RequestException as exc:
            self.stderr.write(f"IndexNow: помилка мережі {exc}")
            return
        self.stdout.write(f"IndexNow: {len(urls)} адрес, відповідь {response.status_code}")
