"""Microsoft Clarity id for the public pages.

Staff browse the site all day and would flood the heatmaps, so they never get the script.
The script itself loads only after the visitor allows analytics (static/carpaty/js/clarity.js).
"""
import re

from django.conf import settings

VALID_ID = re.compile(r"^[a-z0-9]{6,16}$")


def clarity_project(request):
    project = getattr(settings, "CLARITY_PROJECT_ID", "") or ""
    user = getattr(request, "user", None)
    if not VALID_ID.match(project) or getattr(user, "is_staff", False):
        return {"clarity_project": ""}
    return {"clarity_project": project}
