"""JSON payloads of the «Карпати» site design (see house/services/site_data.py).

Built from public objects only and cached for a few minutes, so a busy home page
costs one database pass per cache period, not one per visitor.
"""
from __future__ import annotations

from django.core.cache import cache
from django.http import Http404, JsonResponse
from django.views.decorators.http import require_GET

from house.models import Property
from house.services import site_data
from house.services.crm_import_policy import is_public_property

TTL = 300
NAMES = ("objects", "market", "points3d", "listings")


def payloads() -> dict:
    data = cache.get("site-data:v1")
    if data is None:
        _props, rows = site_data.build_rows()
        data = {
            "objects": rows,
            "market": site_data.build_market(rows),
            "points3d": site_data.build_points3d(rows),
            "listings": site_data.build_listings(rows),
        }
        cache.set("site-data:v1", data, TTL)
    return data


def _json(payload) -> JsonResponse:
    response = JsonResponse(payload, safe=False, json_dumps_params={"ensure_ascii": False, "separators": (",", ":")})
    response["Cache-Control"] = f"public, max-age={TTL}"
    response["X-Robots-Tag"] = "noindex"
    return response


@require_GET
def site_payload(request, name: str):
    if name not in NAMES:
        raise Http404("Unknown payload")
    return _json(payloads()[name])


@require_GET
def site_object(request, pk: int):
    key = f"site-data:obj:{pk}"
    detail = cache.get(key)
    if detail is None:
        prop = (Property.objects.filter(pk=pk).select_related("property_type", "deal_type")
                .prefetch_related("images", "features").first())
        if not prop or not is_public_property(prop):
            raise Http404("Property not found")
        detail = site_data.build_detail(prop)
        cache.set(key, detail, TTL)
    return _json(detail)
