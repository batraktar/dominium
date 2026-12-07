"""Seasonal decoration of the public site.

``SITE_SEASON=auto`` (default) shows the winter snow from December to February, ``winter``
shows it always and ``off`` never. Other seasons get their own value when they are made.
"""
from datetime import date

from django.conf import settings

WINTER_MONTHS = {12, 1, 2}


def current_season(today: date | None = None) -> str:
    mode = (getattr(settings, "SITE_SEASON", "auto") or "auto").strip().lower()
    if mode in {"off", "none", ""}:
        return ""
    if mode == "auto":
        return "winter" if (today or date.today()).month in WINTER_MONTHS else ""
    return mode


def site_season(request):
    return {"site_season": current_season()}
