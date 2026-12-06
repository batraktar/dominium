"""Admin API for the hand-made settings of the «Карпати» pages (staff only).

GET  /api/site-design/ppm/            settlements with the automatic median and the hand price
POST /api/site-design/ppm/            {"city": "Хуст", "ppm": 650}  or  {"city": "Хуст", "ppm": null} to reset
GET  /api/site-design/marquee/        speed and icons of the running settlement names
POST /api/site-design/marquee/        multipart "file" (SVG/PNG) to add an icon, or JSON {"speed": 90}
DELETE /api/site-design/marquee/<id>/ remove one icon
"""
from __future__ import annotations

import json

from django.http import JsonResponse
from django.views.decorators.http import require_http_methods

from house.services import site_design

PPM_MAX = 100000


def _staff(request):
    if not request.user.is_authenticated or not request.user.is_staff:
        return JsonResponse({"error": "forbidden"}, status=403)
    return None


def _body(request) -> dict:
    try:
        data = json.loads(request.body or b"{}")
    except (ValueError, UnicodeDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _ppm_rows() -> list[dict]:
    from dominium_backend.views.site_data import payloads  # cached payloads, rebuilt after a save

    out = []
    for c in payloads()["market"]["cities"]:
        auto = c.get("ppm_auto") if c.get("ppm_hand") else c.get("ppm")
        out.append({"name": c["name"], "n": c["n"], "ppm_n": c.get("ppm_n", 0), "auto": auto,
                    "hand": c["ppm"] if c.get("ppm_hand") else None, "lat": c["lat"], "lng": c["lng"]})
    return out


@require_http_methods(["GET", "POST"])
def city_ppm_view(request):
    guard = _staff(request)
    if guard:
        return guard
    if request.method == "POST":
        data = _body(request)
        city = str(data.get("city") or "").strip()
        known = {row["name"] for row in _ppm_rows()}
        if city not in known:
            return JsonResponse({"error": "Невідомий населений пункт."}, status=400)
        raw = data.get("ppm")
        if raw in (None, ""):
            site_design.set_ppm(city, None)
        else:
            try:
                ppm = int(raw)
            except (TypeError, ValueError):
                return JsonResponse({"error": "Ціна має бути цілим числом."}, status=400)
            if not 1 <= ppm <= PPM_MAX:
                return JsonResponse({"error": f"Ціна від 1 до {PPM_MAX} $ за м²."}, status=400)
            site_design.set_ppm(city, ppm)
    return JsonResponse({"results": _ppm_rows()})


@require_http_methods(["GET", "POST"])
def marquee_view(request):
    guard = _staff(request)
    if guard:
        return guard
    try:
        if request.method == "POST" and request.FILES.get("file"):
            upload = request.FILES["file"]
            site_design.add_icon(upload.name, upload.read(site_design.MAX_PNG_BYTES + 1))
        elif request.method == "POST":
            speed = _body(request).get("speed")
            if not isinstance(speed, int):
                return JsonResponse({"error": "Швидкість — ціле число секунд."}, status=400)
            site_design.set_speed(speed)
    except ValueError as exc:
        return JsonResponse({"error": str(exc)}, status=400)
    data = site_design.marquee()
    return JsonResponse({"speed": data["speed"], "range": site_design.SPEED_RANGE,
                         "icons": [{k: i[k] for k in ("id", "url", "name") if k in i} for i in data["icons"]]})


@require_http_methods(["DELETE"])
def marquee_icon_view(request, icon_id: str):
    guard = _staff(request)
    if guard:
        return guard
    site_design.remove_icon(icon_id)
    return marquee_view(_as_get(request))


def _as_get(request):
    request.method = "GET"
    return request
