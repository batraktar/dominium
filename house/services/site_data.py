"""Data of the «Карпати» site design, built from the public objects only.

The pages of the new design (home, search, object) read a few compact JSON payloads:

* ``objects`` — one short row per public object (search, map, charts);
* ``obj/<id>`` — one object with photos, description and other currencies;
* ``market`` — counts, settlements with the median price per m², map points;
* ``points3d`` — the map points with the area, for the 3D relief;
* ``listings`` — the newest objects for sale with a photo, for the home strip.

Every payload goes through :func:`public_properties_queryset`, so archived and
non-advertised CRM objects never reach the browser. Text that the pages insert as
HTML is made safe here: titles and addresses lose ``<``, ``>`` and ``"``,
description paragraphs are HTML-escaped.
"""
from __future__ import annotations

import html
import re
import statistics
from collections import Counter, defaultdict

from django.utils import timezone

from house.services.crm_import_policy import public_properties_queryset
from house.services.crm_locality import load_places
from house.services.property_locations import _known_names, _settlement_of
from house.services import site_design
from house.services.card_thumbs import card_url
from house.services.search import apply_currency_display
from house.utils.currency import get_exchange_rates

CURRENCIES = {"USD": {"symbol": "$"}, "EUR": {"symbol": "€"}, "UAH": {"symbol": "₴"}}
SIGNATURE = "Агенція нерухомості DOMINIUM робить"
LISTINGS = 12


def _plain(text) -> str:
    """One line of text that is safe both as textContent and inside HTML."""
    text = html.unescape(str(text or ""))
    return re.sub(r"\s+", " ", text.replace("<", "").replace(">", "").replace('"', "”")).strip()


def _paragraphs(description: str) -> list[str]:
    raw = re.findall(r"<p[^>]*>(.*?)</p>", description or "", re.S) or re.split(r"\n\s*\n", description or "")
    out = []
    for part in raw:
        text = html.unescape(re.sub(r"<[^>]+>", " ", part))
        text = re.sub(r"\s+", " ", text).strip()
        if text and SIGNATURE not in text:
            out.append(html.escape(text))
    return out


def _images(prop) -> list:
    return [i for i in sorted(prop.images.all(), key=lambda i: (not i.is_main, i.sort_order, i.id)) if i.image]


def _photos(prop) -> list[str]:
    return [i.image.url for i in _images(prop)]


def _queryset():
    return (
        public_properties_queryset()
        .select_related("property_type", "deal_type")
        .prefetch_related("images", "features")
        .order_by("-created_at", "-id")
    )


def _thumb(image) -> str:
    url = card_url(image)
    return "" if url == image.url else url


def _row(prop, known) -> dict:
    images = _images(prop)
    price = getattr(prop, "price_usd_display", None)
    return {
        "id": prop.id,
        "s": prop.slug,
        "t": _plain(prop.title),
        "city": _settlement_of(prop.address, known) or _plain((prop.address or "").split(",")[0]),
        "a": _plain(prop.address),
        "lat": prop.latitude,
        "lng": prop.longitude,
        "p": float(price) if price is not None else None,
        "m": prop.area or None,
        "rm": prop.rooms_known or None,
        "d": _plain(prop.deal_type.name) if prop.deal_type else "",
        "k": _plain(prop.property_type.name) if prop.property_type else "",
        "img": images[0].image.url if images else "",
        # small copy for cards when it is ready (card_thumbs); the channel bot keeps the full "img"
        "th": _thumb(images[0].image) if images else "",
        "n": len(images),
        "c": timezone.localtime(prop.created_at).date().isoformat() if prop.created_at else "",
        "u": prop.get_absolute_url(),
    }


def build_rows() -> tuple[list, list[dict]]:
    """Public objects (with prices converted to USD) and their short rows."""
    props = list(_queryset())
    apply_currency_display(props, get_exchange_rates(), CURRENCIES, "USD")
    known = _known_names()
    return props, [_row(p, known) for p in props]


def build_detail(prop) -> dict:
    apply_currency_display([prop], get_exchange_rates(), CURRENCIES, "USD")
    row = _row(prop, _known_names())
    row.update(
        imgs=_photos(prop),
        desc=_paragraphs(prop.description),
        cur=list(getattr(prop, "other_currency_values", []) or []),
        feat=[{"id": f.id, "name": _plain(f.name)} for f in prop.features.all()],
    )
    return row


def _is_sale(row) -> bool:
    return row["d"] != "Оренда"


def _ppm_ok(row) -> bool:
    return _is_sale(row) and (row["p"] or 0) > 1000 and (row["m"] or 0) > 10 and row["k"] in ("Будинок", "Квартира")


def build_market(rows: list[dict]) -> dict:
    places = {name: (lat, lng) for name, lat, lng, _r in load_places()}
    by_city = defaultdict(list)
    for r in rows:
        if r["city"]:
            by_city[r["city"]].append(r)
    cities = []
    for name, group in by_city.items():
        ppm = [r["p"] / r["m"] for r in group if _ppm_ok(r)]
        coords = [(r["lat"], r["lng"]) for r in group if r["lat"] and r["lng"]]
        lat, lng = places.get(name) or (
            (sum(c[0] for c in coords) / len(coords), sum(c[1] for c in coords) / len(coords)) if coords else (None, None)
        )
        if lat is None:
            continue
        city = {"name": name, "n": len(group), "lat": round(lat, 4), "lng": round(lng, 4)}
        if ppm:
            city.update(ppm=round(statistics.median(ppm)), ppm_n=len(ppm))
        cities.append(city)
    cities.sort(key=lambda c: (-c["n"], c["name"]))
    site_design.apply_ppm(cities)
    point = lambda r: [round(r["lat"], 4), round(r["lng"], 4), r["city"], r["p"], 0 if _is_sale(r) else 1, r["k"]]
    return {
        "points": [point(r) for r in rows if r["lat"] and r["lng"]],
        "cities": cities,
        "total": len(rows),
        "date": timezone.localdate().isoformat(),
        "types": Counter(r["k"] for r in rows if r["k"]).most_common(),
        "deals": dict(Counter(r["d"] for r in rows if r["d"])),
        "ncity": len(by_city),
        "all": [[r["city"], 0 if _is_sale(r) else 1, r["k"]] for r in rows],
        "marquee": site_design.public_marquee(),
    }


def build_points3d(rows: list[dict]) -> list:
    return [[round(r["lat"], 4), round(r["lng"], 4), r["city"], r["p"], 0 if _is_sale(r) else 1, r["k"], r["m"]]
            for r in rows if r["lat"] and r["lng"]]


def build_listings(rows: list[dict]) -> list[dict]:
    keys = ("id", "img", "th", "city", "a", "p", "m", "rm", "k", "u", "t")
    fresh = [r for r in rows if _is_sale(r) and r["img"] and r["p"]]
    return [{k: r[k] for k in keys} for r in fresh[:LISTINGS]]
