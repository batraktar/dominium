from __future__ import annotations

import re
from typing import Any

from django.db.models import Q

from house.models import AppSettings, ExternalProperty, Property

DEFAULT_CRM_IMPORT_TAG = "реклама"


def get_crm_import_tag() -> str:
    crm_settings = AppSettings.get("crm", {})
    if not isinstance(crm_settings, dict):
        return DEFAULT_CRM_IMPORT_TAG
    return str(crm_settings.get("import_tag") or DEFAULT_CRM_IMPORT_TAG).strip()


def extract_crm_tags(item: dict[str, Any]) -> set[str]:
    tags: set[str] = set()
    tags_cache = item.get("tags_cache")
    if isinstance(tags_cache, str):
        if tags_cache.lstrip().startswith("a:"):
            tags.update(
                value.strip().casefold()
                for value in re.findall(r's:\d+:"([^"]*)"', tags_cache)
                if value.strip()
            )
        else:
            tags.update(part.strip().casefold() for part in tags_cache.split(",") if part.strip())

    raw_tags = item.get("tags")
    if isinstance(raw_tags, list):
        for raw_tag in raw_tags:
            if isinstance(raw_tag, str):
                value = raw_tag
            elif isinstance(raw_tag, dict):
                value = raw_tag.get("name") or raw_tag.get("title") or raw_tag.get("label")
            else:
                value = ""
            if value:
                tags.add(str(value).strip().casefold())
    return tags


def has_crm_import_tag(item: dict[str, Any], required_tag: str | None = None) -> bool:
    normalized_tag = str(required_tag or get_crm_import_tag()).strip().casefold()
    return bool(normalized_tag) and normalized_tag in extract_crm_tags(item)


def public_properties_queryset(queryset=None):
    """Queryset of properties that may be shown to anonymous visitors.

    A property is public only when it is not archived and, for objects that
    came from Realtsoft CRM, when its CRM record carries the configured
    import tag (``реклама`` by default) — mirrored in
    ``ExternalProperty.is_import_eligible``. Own/manual properties (no
    Realtsoft source) stay public. Every public listing, search, sitemap,
    map and detail endpoint must go through this helper so the tag rule
    cannot silently leak through one forgotten view again.
    """
    qs = Property.objects.all() if queryset is None else queryset
    return (
        qs.filter(is_archived=False)
        .filter(
            ~Q(external_source="realtsoft")
            | Q(
                external_sources__source="realtsoft",
                external_sources__is_import_eligible=True,
            )
        )
        .distinct()
    )


def is_public_property(property_obj) -> bool:
    """Single-object counterpart of :func:`public_properties_queryset`."""
    if property_obj is None or property_obj.is_archived:
        return False
    if property_obj.external_source != "realtsoft":
        return True
    return property_obj.external_sources.filter(
        source="realtsoft", is_import_eligible=True
    ).exists()


def refresh_crm_import_eligibility(required_tag: str | None = None) -> int:
    tag = required_tag or get_crm_import_tag()
    changed = 0
    for external in ExternalProperty.objects.filter(source="realtsoft").only(
        "id", "raw_data", "is_import_eligible"
    ):
        eligible = has_crm_import_tag(external.raw_data or {}, tag)
        if external.is_import_eligible != eligible:
            ExternalProperty.objects.filter(pk=external.pk).update(
                is_import_eligible=eligible
            )
            changed += 1
    return changed
