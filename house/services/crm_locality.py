"""Locality, coordinates and title cleanup for objects imported from Realtsoft CRM.

Realtsoft sends a numeric ``city_id`` without a name. Only a handful of ids are
known by name, so most addresses used to lose their settlement and the public
location filter could not find them. The settlement is now resolved in this order:

1. a known ``city_id`` from ``KNOWN_CITY_NAMES``;
2. the settlement most other objects with the same ``city_id`` resolve to
   (consensus over stored CRM payloads, robust to one badly geocoded object);
3. the nearest settlement to the object's own coordinates, within ``MAX_PLACE_KM``.

Settlements come from ``house/data/zakarpattia_places.json`` (OpenStreetMap, ODbL).
"""

from __future__ import annotations

import json
import math
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

KNOWN_CITY_NAMES = {
    "2891": "Мукачево",
    "2943": "Ужгород",
    "2970": "Горінчово",
    "2976": "Хуст",
    "43914": "Іза",
}

# Realtsoft region id of Zakarpattia oblast; every DOMINIUM object carries it.
ZAKARPATTIA_REGION_ID = "2826"
# Generous bounding box of the oblast: points outside are geocoding mistakes.
ZAKARPATTIA_BBOX = (47.85, 48.75, 22.10, 24.65)  # lat_min, lat_max, lng_min, lng_max
MAX_PLACE_KM = 5.0
CONSENSUS_SAMPLE = 40

PLACES_FILE = Path(__file__).resolve().parent.parent / "data" / "zakarpattia_places.json"


@lru_cache(maxsize=1)
def load_places() -> tuple[tuple[str, float, float, int], ...]:
    payload = json.loads(PLACES_FILE.read_text(encoding="utf-8"))
    return tuple((str(n), float(la), float(lo), int(r)) for n, la, lo, r in payload["places"])


def _to_float(value) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def in_zakarpattia(lat: float | None, lng: float | None) -> bool:
    if lat is None or lng is None:
        return False
    lat_min, lat_max, lng_min, lng_max = ZAKARPATTIA_BBOX
    return lat_min <= lat <= lat_max and lng_min <= lng <= lng_max


def clean_coordinates(item: dict) -> tuple[float | None, float | None]:
    """Return CRM coordinates, or (None, None) when they are missing or misplaced.

    Objects of the Zakarpattia region geocoded into another oblast would put a
    wrong pin on the map, so such coordinates are dropped instead of shown.
    """
    lat = _to_float(item.get("map_lat"))
    lng = _to_float(item.get("map_lng"))
    if lat is None or lng is None or (lat == 0 and lng == 0):
        return None, None
    region_id = str(item.get("region_id") or "")
    if region_id == ZAKARPATTIA_REGION_ID and not in_zakarpattia(lat, lng):
        return None, None
    return lat, lng


def nearest_place(lat: float | None, lng: float | None, max_km: float = MAX_PLACE_KM) -> str:
    if lat is None or lng is None or not in_zakarpattia(lat, lng):
        return ""
    best_name, best_km = "", max_km
    cos_lat = math.cos(math.radians(lat))
    for name, plat, plng, _rank in load_places():
        km = math.hypot((plat - lat) * 111.2, (plng - lng) * 111.2 * cos_lat)
        if km <= best_km:
            best_name, best_km = name, km
    return best_name


def consensus_place(city_id: str, own: str = "") -> str:
    """Settlement most stored objects with this CRM ``city_id`` resolve to.

    On a tie the object's own nearest settlement wins, so the address does not
    switch between two villages from one sync to the next.
    """
    if not city_id:
        return ""
    from house.models import ExternalProperty

    votes: Counter[str] = Counter()
    payloads = (
        ExternalProperty.objects.filter(source="realtsoft")
        .exclude(raw_data={})
        .values_list("raw_data", flat=True)
        .order_by("-crm_property_id")
    )
    for raw in payloads.iterator():
        if not isinstance(raw, dict) or str(raw.get("city_id") or "") != city_id:
            continue
        name = nearest_place(*clean_coordinates(raw))
        if name:
            votes[name] += 1
        if sum(votes.values()) >= CONSENSUS_SAMPLE:
            break
    if not votes:
        return ""
    top = max(votes.values())
    leaders = sorted(name for name, count in votes.items() if count == top)
    return own if own in leaders else leaders[0]


_SETTLEMENT_IN_STREET = re.compile(
    r"^\s*(?:с\.|смт\.?|м\.|село|селище|місто)\s*([^,]+?)\s*(?:,\s*(.*))?$", re.IGNORECASE
)


def _split_street(item: dict) -> tuple[str, str]:
    """CRM managers sometimes type the village into the street field:
    "с. Тячівка" or "село Велика Уголька, вул. Центральна". Returns the known
    settlement and the rest of the street, or ("", street)."""
    street = str(item.get("street_name") or "").strip()
    match = _SETTLEMENT_IN_STREET.match(street)
    if not match:
        return "", street
    wanted = match.group(1).casefold()
    for name, *_ in load_places():
        if name.casefold() == wanted:
            return name, (match.group(2) or "").strip()
    return "", street


def settlement_in_street(item: dict) -> str:
    return _split_street(item)[0]


def street_without_settlement(item: dict) -> str:
    return _split_street(item)[1]


def resolve_locality(item: dict, use_consensus: bool = True) -> str:
    city_id = str(item.get("city_id") or "").strip()
    known = KNOWN_CITY_NAMES.get(city_id)
    if known:
        return known
    typed = settlement_in_street(item)
    if typed:
        return typed
    if use_consensus:
        agreed = consensus_place(city_id, nearest_place(*clean_coordinates(item)))
        if agreed:
            return agreed
    return nearest_place(*clean_coordinates(item))


_SHORT_ABBREVIATIONS = {"м", "с", "смт", "вул", "пр", "просп", "пров", "кв", "буд", "р", "р-н", "обл", "ж", "т", "га"}
_SPACES = re.compile(r"\s+")


def clean_title(raw: str) -> str:
    """Normalise CRM titles like ``"Продаж . Квартира .Корзо. Центр .Ужгород"``.

    Dots used as separators become ``", "``; dots of abbreviations such as
    ``"м. Хуст"`` or ``"с. Тячівка"`` stay untouched.
    """
    text = _SPACES.sub(" ", str(raw or "")).strip()
    if not text:
        return ""

    def separator(match: re.Match) -> str:
        before = match.group(1)
        word = re.split(r"[\s,]", before)[-1].lower().rstrip("-")
        if word in _SHORT_ABBREVIATIONS:
            return f"{before}. "
        return f"{before}, "

    # A dot glued to the next word ("Квартира .Корзо") or surrounded by spaces.
    text = re.sub(r"(\S+)\s*\.\s*(?=[^\s\d.,])", separator, text)
    text = re.sub(r"\s+,", ",", text)
    text = re.sub(r",\s*,+", ",", text)
    text = re.sub(r"\s*\.\s*$", "", text)
    return text.strip(" ,")
