"""Hand-made settings of the «Карпати» pages that the admin edits.

* ``city_ppm`` — price per m² typed by hand for a settlement; it replaces the
  automatic median on the site (bars, price sentence, town cards) until reset.
* ``city_marquee`` — the running names of settlements on the home page: speed
  and the owner's own icons (SVG or PNG) shown between the names.

Both live in :class:`house.models.AppSettings`; saving drops the cached site
payloads so the change is visible on the next page load.
"""
from __future__ import annotations

import io
import os
import uuid

from django.core.cache import cache
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from PIL import Image, UnidentifiedImageError

from house.models import AppSettings
from house.services.svg_clean import clean_svg

PPM_KEY = "city_ppm"
MARQUEE_KEY = "city_marquee"
ICON_DIR = "site-design/marquee"
MAX_ICONS = 12
MAX_PNG_BYTES = 1024 * 1024
SPEED_DEFAULT = 90  # seconds for one full pass of the names; the old value was 40
SPEED_RANGE = (30, 240)


def drop_site_cache() -> None:
    cache.delete("site-data:v1")


def ppm_overrides() -> dict[str, int]:
    value = AppSettings.get(PPM_KEY, {})
    return {str(k): int(v) for k, v in value.items() if str(v).isdigit()} if isinstance(value, dict) else {}


def set_ppm(city: str, ppm: int | None) -> dict[str, int]:
    data = ppm_overrides()
    if ppm is None:
        data.pop(city, None)
    else:
        data[city] = int(ppm)
    AppSettings.set(PPM_KEY, data)
    drop_site_cache()
    return data


def apply_ppm(cities: list[dict]) -> None:
    """Put hand-typed prices over the medians; the median stays in ``ppm_auto``."""
    over = ppm_overrides()
    for city in cities:
        if city["name"] in over:
            city["ppm_auto"] = city.get("ppm")
            city["ppm"] = over[city["name"]]
            city["ppm_hand"] = True
            city.setdefault("ppm_n", 0)


def marquee() -> dict:
    value = AppSettings.get(MARQUEE_KEY, {})
    value = value if isinstance(value, dict) else {}
    icons = [i for i in value.get("icons", []) if isinstance(i, dict) and i.get("url")]
    speed = value.get("speed", SPEED_DEFAULT)
    speed = speed if isinstance(speed, int) and SPEED_RANGE[0] <= speed <= SPEED_RANGE[1] else SPEED_DEFAULT
    return {"speed": speed, "icons": icons}


def _save_marquee(data: dict) -> dict:
    AppSettings.set(MARQUEE_KEY, data)
    drop_site_cache()
    return data


def set_speed(speed: int) -> dict:
    data = marquee()
    data["speed"] = max(SPEED_RANGE[0], min(SPEED_RANGE[1], int(speed)))
    return _save_marquee(data)


def _png_bytes(raw: bytes) -> bytes:
    if len(raw) > MAX_PNG_BYTES:
        raise ValueError("PNG більший за 1 МБ.")
    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.format != "PNG":
                raise ValueError("Потрібен файл PNG або SVG.")
            img.verify()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("Файл пошкоджений або не є PNG.") from exc
    return raw


def add_icon(name: str, raw: bytes) -> dict:
    data = marquee()
    if len(data["icons"]) >= MAX_ICONS:
        raise ValueError(f"Не більше {MAX_ICONS} значків.")
    ext = os.path.splitext(name.lower())[1]
    if ext == ".svg":
        body = clean_svg(raw)
    elif ext == ".png":
        body = _png_bytes(raw)
    else:
        raise ValueError("Потрібен файл PNG або SVG.")
    icon_id = uuid.uuid4().hex[:12]
    path = default_storage.save(f"{ICON_DIR}/{icon_id}{ext}", ContentFile(body))
    data["icons"].append({"id": icon_id, "url": default_storage.url(path), "path": path, "name": name[:80]})
    return _save_marquee(data)


def remove_icon(icon_id: str) -> dict:
    data = marquee()
    keep = []
    for icon in data["icons"]:
        if icon.get("id") == icon_id:
            if icon.get("path") and default_storage.exists(icon["path"]):
                default_storage.delete(icon["path"])
        else:
            keep.append(icon)
    data["icons"] = keep
    return _save_marquee(data)


def public_marquee() -> dict:
    data = marquee()
    return {"speed": data["speed"], "icons": [i["url"] for i in data["icons"]]}
