"""Which design the public pages use: the classic site or the new «Карпати» design.

``SITE_DESIGN=carpaty`` switches the home, search (with region and city pages) and object
pages to the new design; ``SITE_DESIGN=classic`` (the default) keeps the classic homepage
and the React pages. Going back is one environment variable and a restart, no code deploy.

Staff can preview a design on the live site: ``?design=carpaty`` or ``?design=classic``
is remembered in their session until they ask for the other one. Visitors cannot switch.
"""
from __future__ import annotations

from django.conf import settings

CLASSIC, CARPATY = "classic", "carpaty"
DESIGNS = {CLASSIC, CARPATY}
SESSION_KEY = "site_design_preview"


def _is_staff(request) -> bool:
    user = getattr(request, "user", None)
    return bool(user is not None and user.is_authenticated and user.is_staff)


def current_design(request) -> str:
    configured = (getattr(settings, "SITE_DESIGN", CLASSIC) or CLASSIC).strip().lower()
    design = configured if configured in DESIGNS else CLASSIC
    if _is_staff(request):
        asked = (request.GET.get("design") or "").strip().lower()
        if asked in DESIGNS and hasattr(request, "session"):
            request.session[SESSION_KEY] = asked
        preview = request.session.get(SESSION_KEY) if hasattr(request, "session") else None
        if preview in DESIGNS:
            design = preview
    return design


def is_carpaty(request) -> bool:
    return current_design(request) == CARPATY


def home_template(request) -> str:
    return "carpaty/home.html" if is_carpaty(request) else "home_classic.html"
