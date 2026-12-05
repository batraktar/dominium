"""Settlements of published objects, and the public location filter.

Addresses of CRM objects start with the settlement (``"Виноградів, Ковача, 20"``),
manual objects may write it as ``"м. Хуст, ..."``. The filter matches the
settlement as a whole address part, so ``"Хуст"`` no longer finds ``"Хустська"``
street in another town.
"""

from __future__ import annotations

import re
from collections import Counter

from django.db.models import Q

from house.services.crm_locality import KNOWN_CITY_NAMES, load_places

_PREFIX = r"(?:м\.|с\.|смт\.?|селище|село|місто)?\s*"


def location_filter(location: str) -> Q:
    name = re.escape(location.strip())
    return Q(address__iregex=rf"(^|,\s*){_PREFIX}{name}\s*(,|$)")


def _known_names() -> dict[str, str]:
    names = {name for name, *_ in load_places()} | set(KNOWN_CITY_NAMES.values())
    return {name.casefold(): name for name in names}


def _settlement_of(address: str, known: dict[str, str]) -> str:
    for part in str(address or "").split(","):
        cleaned = re.sub(rf"^{_PREFIX}", "", part.strip(), flags=re.IGNORECASE).strip()
        match = known.get(cleaned.casefold())
        if match:
            return match
    return ""


def public_properties():
    from house.models import Property

    return Property.objects.filter(is_archived=False).filter(
        ~Q(external_source="realtsoft")
        | Q(external_sources__source="realtsoft", external_sources__is_import_eligible=True)
    ).distinct()


def settlement_counts() -> list[dict]:
    known = _known_names()
    counts: Counter[str] = Counter()
    # Select the id too: DISTINCT over the address alone would merge two
    # different objects that share an address.
    for _pk, address in public_properties().values_list("id", "address"):
        name = _settlement_of(address, known)
        if name:
            counts[name] += 1
    return [
        {"name": name, "count": count}
        for name, count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))
    ]
