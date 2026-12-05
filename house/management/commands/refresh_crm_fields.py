"""Re-apply the CRM field mapping to already imported objects without calling the CRM.

Every synced object keeps the last Realtsoft payload in ``ExternalProperty.raw_data``.
This command maps those payloads again, so fixes in the mapping (settlement in the
address, full price instead of price per m², clean titles, coordinates outside the
region, no flat number in the public address) reach existing objects at once,
instead of waiting for the next full sync.

    python manage.py refresh_crm_fields --dry-run
    python manage.py refresh_crm_fields
"""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db import transaction

from house.management.commands.sync_crm_properties import _map_crm_item_to_property
from house.models import ExternalProperty

REFRESHED_FIELDS = ("title", "address", "price", "latitude", "longitude")


class Command(BaseCommand):
    help = "Перезастосовує мапінг CRM до вже імпортованих об'єктів зі збережених даних."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Лише показати зміни.")
        parser.add_argument("--limit", type=int, default=0, help="Обробити не більше N об'єктів.")

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        limit = options["limit"]
        queryset = (
            ExternalProperty.objects.filter(source="realtsoft")
            .exclude(raw_data={})
            .select_related("property")
            .order_by("id")
        )
        if limit:
            queryset = queryset[:limit]

        changed = unchanged = 0
        per_field = {field: 0 for field in REFRESHED_FIELDS}
        for ext in queryset:
            raw = ext.raw_data if isinstance(ext.raw_data, dict) else {}
            if not raw:
                continue
            mapped = _map_crm_item_to_property(raw)
            prop = ext.property
            updates = {}
            for field in REFRESHED_FIELDS:
                new_value = mapped[field]
                if field in {"title", "address"} and not new_value:
                    continue
                if getattr(prop, field) != new_value:
                    updates[field] = new_value
            if not updates:
                unchanged += 1
                continue
            changed += 1
            for field in updates:
                per_field[field] += 1
            if dry_run:
                self.stdout.write(
                    f"  CRM#{ext.crm_property_id}: "
                    + "; ".join(f"{k}: {getattr(prop, k)!s:.40} → {v!s:.40}" for k, v in updates.items())
                )
                continue
            with transaction.atomic():
                for field, value in updates.items():
                    setattr(prop, field, value)
                prop.save(update_fields=list(updates), keep_coordinates=False)

        summary = ", ".join(f"{field} {count}" for field, count in per_field.items())
        prefix = "[DRY RUN] " if dry_run else ""
        self.stdout.write(
            self.style.SUCCESS(f"{prefix}Змінено об'єктів: {changed}, без змін: {unchanged}. Поля: {summary}.")
        )
