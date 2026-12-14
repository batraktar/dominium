"""Keeps the site in step with the Realtsoft list, not only with its newest objects.

The CRM list returns active objects only. An object that was sold or closed simply
disappears from it, so a full sync has to compare the list with the site and take the
missing objects down. An object tagged «реклама» long after it was created is also found
only by a full sync: it keeps its real CRM date, so the channel and the bot do not announce
a month-old object as new.
"""

from __future__ import annotations

from datetime import datetime, timezone as dt_timezone
from typing import Any

from house.models import ExternalProperty, Property

# more objects than this share gone at once means the CRM answered badly, not a sale
MAX_MISSING_SHARE = 0.25


def listing_ids(client, per_page: int = 150) -> set[int]:
    """Every object id in the CRM list. The CRM repeats the last page past the end."""
    seen: set[int] = set()
    page = 1
    while True:
        response = client.search_estate(page=page, per_page=per_page)
        items = response if isinstance(response, list) else response.get("data") or response.get("items") or []
        fresh = {int(item["id"]) for item in items if item.get("id")} - seen
        if not fresh:
            return seen
        seen |= fresh
        page += 1


def missing_on_crm(seen: set[int]):
    return ExternalProperty.objects.filter(
        source="realtsoft", property__is_archived=False
    ).exclude(crm_property_id__in=seen)


def archive_missing(client, seen: set[int], *, per_page: int = 150, dry_run: bool = False) -> tuple[int, str]:
    """Archive the objects that left the CRM list. Returns (count, warning).

    The list shifts while it is read page by page, so an object absent from the first pass
    is taken down only when a second full pass does not have it either.
    """
    if not seen or not missing_on_crm(seen).exists():
        return 0, ""
    confirmed = seen | listing_ids(client, per_page)
    gone = list(missing_on_crm(confirmed).values_list("id", "property_id"))
    active = ExternalProperty.objects.filter(source="realtsoft", property__is_archived=False).count()
    if len(gone) > active * MAX_MISSING_SHARE:
        return 0, f"у списку CRM немає {len(gone)} з {active} об'єктів сайту: схоже на збій CRM, нічого не знято"
    if not dry_run and gone:
        Property.objects.filter(pk__in=[p for _, p in gone]).update(is_archived=True)
        ExternalProperty.objects.filter(pk__in=[e for e, _ in gone]).update(is_import_eligible=False)
    return len(gone), ""


def crm_created_at(item: dict[str, Any]) -> datetime | None:
    try:
        return datetime.fromtimestamp(int(item.get("created_at")), tz=dt_timezone.utc)
    except (TypeError, ValueError, OverflowError, OSError):
        return None
