"""Seasonal decoration switch for templates.

What the snow looks like and when it falls is set in the admin tab «Сніг» (season app).
``SITE_SEASON=off`` in the environment is the emergency switch: the snow script is not even loaded.
"""
from django.conf import settings


def snow_allowed() -> bool:
    return (getattr(settings, "SITE_SEASON", "auto") or "auto").strip().lower() not in {"off", "none"}


def site_season(request):
    return {"snow_allowed": snow_allowed()}
