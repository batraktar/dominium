"""IndexNow key file: search engines fetch /<key>.txt to confirm the site owns the key."""
from __future__ import annotations

from django.conf import settings
from django.http import Http404, HttpResponse
from django.views.decorators.http import require_GET


@require_GET
def key_file(request, key: str):
    expected = str(getattr(settings, "INDEXNOW_KEY", "") or "").strip()
    if not expected or key != expected:
        raise Http404
    return HttpResponse(expected, content_type="text/plain; charset=utf-8")
