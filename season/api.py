"""Snow settings: the public config the site's snow script reads, and the admin tab «Сніг»."""
import json
import re

from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_http_methods

from .models import LIMITS, SnowSettings

HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
CHOICES = {"mode": dict(SnowSettings.MODES), "look": dict(SnowSettings.LOOKS)}
BOOLS = ("shake", "near")
PUBLIC_TTL = 60


def settings_json(cfg: SnowSettings) -> dict:
    data = {f: getattr(cfg, f) for f in (*LIMITS, *CHOICES, *BOOLS, "color")}
    data["active_now"] = cfg.active()
    return data


@require_GET
def public_config(request):
    cfg = SnowSettings.load()
    data = settings_json(cfg)
    data["active"] = data.pop("active_now")
    del data["mode"]
    response = JsonResponse(data)
    response["Cache-Control"] = f"public, max-age={PUBLIC_TTL}"
    return response


def _clean(body: dict) -> tuple[dict, str]:
    clean = {}
    for field, (low, high) in LIMITS.items():
        if field in body:
            try:
                value = int(body[field])
            except (TypeError, ValueError):
                return {}, f"{field}: потрібне число"
            if not low <= value <= high:
                return {}, f"{field}: від {low} до {high}"
            clean[field] = value
    for field, options in CHOICES.items():
        if field in body:
            if body[field] not in options:
                return {}, f"{field}: невідоме значення"
            clean[field] = body[field]
    for field in BOOLS:
        if field in body:
            clean[field] = bool(body[field])
    if "color" in body:
        if not isinstance(body["color"], str) or not HEX.match(body["color"]):
            return {}, "color: колір у форматі #rrggbb"
        clean["color"] = body["color"].lower()
    return clean, ""


@require_http_methods(["GET", "POST"])
def admin_settings(request):
    if not (request.user.is_authenticated and request.user.is_staff):
        return JsonResponse({"error": "Лише для співробітників"}, status=403)
    cfg = SnowSettings.load()
    if request.method == "POST":
        try:
            body = json.loads(request.body or b"{}")
        except ValueError:
            return JsonResponse({"error": "Неправильний JSON"}, status=400)
        if body.get("reset"):
            body = {f.name: f.default for f in SnowSettings._meta.fields if f.name not in ("id", "updated_at")}
        clean, error = _clean(body)
        if error:
            return JsonResponse({"error": error}, status=400)
        for field, value in clean.items():
            setattr(cfg, field, value)
        cfg.save()
    return JsonResponse({"settings": settings_json(cfg), "limits": LIMITS,
                         "choices": {k: list(v.items()) for k, v in CHOICES.items()}})
