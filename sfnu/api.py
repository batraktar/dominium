"""Admin tab «Сертифікати»: list, look up by number, add, edit, hide, reorder, delete."""
import json
import re
from datetime import date

from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_GET, require_http_methods

from .models import Member
from .registry import RegistryError, lookup

DIGITS = re.compile(r"^\d{1,8}$")
TEXT = {"full_name": 80, "role": 80}


def member_json(m: Member) -> dict:
    return {"id": m.id, "full_name": m.full_name, "role": m.role, "sfnu_no": m.sfnu_no,
            "register_id": m.register_id, "url": m.url, "fdmu_no": m.fdmu_no,
            "fdmu_valid_to": m.fdmu_valid_to.isoformat() if m.fdmu_valid_to else "",
            "is_director": m.is_director, "visible": m.visible, "order": m.order,
            "checked_at": m.checked_at.isoformat() if m.checked_at else ""}


def _staff(request) -> bool:
    return request.user.is_authenticated and request.user.is_staff


def _deny():
    return JsonResponse({"error": "Лише для співробітників"}, status=403)


def _listing() -> JsonResponse:
    return JsonResponse({"members": [member_json(m) for m in Member.objects.all()]})


def _clean(body: dict) -> tuple[dict, str]:
    clean = {}
    for field, limit in TEXT.items():
        value = str(body.get(field, "")).strip()
        if field == "full_name" and not value:
            return {}, "Вкажіть ім'я"
        if len(value) > limit:
            return {}, f"Задовго: до {limit} символів"
        clean[field] = value
    for field in ("sfnu_no", "register_id"):
        value = str(body.get(field, "")).strip()
        if not DIGITS.match(value):
            return {}, "Номер свідоцтва і номер сторінки реєстру: тільки цифри"
        clean[field] = value
    fdmu = str(body.get("fdmu_no", "")).strip()
    if fdmu and not DIGITS.match(fdmu):
        return {}, "Номер сертифіката: тільки цифри"
    clean["fdmu_no"] = fdmu
    valid = str(body.get("fdmu_valid_to") or "").strip()
    try:
        clean["fdmu_valid_to"] = date.fromisoformat(valid) if valid else None
    except ValueError:
        return {}, "Дата дії сертифіката у форматі РРРР-ММ-ДД"
    clean["is_director"] = bool(body.get("is_director"))
    clean["visible"] = bool(body.get("visible", True))
    return clean, ""


def _save(body: dict) -> JsonResponse | None:
    clean, error = _clean(body)
    if error:
        return JsonResponse({"error": error}, status=400)
    member = Member.objects.filter(pk=body.get("id")).first() if body.get("id") else Member()
    if body.get("id") and member is None:
        return JsonResponse({"error": "Запис не знайдено"}, status=404)
    for field, value in clean.items():
        setattr(member, field, value)
    if body.get("checked"):
        member.checked_at = timezone.now()
    if not member.pk:
        member.order = (Member.objects.order_by("-order").values_list("order", flat=True).first() or 0) + 10
    try:
        with transaction.atomic():
            member.save()
    except IntegrityError:
        return JsonResponse({"error": f"Свідоцтво №{clean['sfnu_no']} вже є у списку"}, status=400)
    if member.is_director:
        Member.objects.exclude(pk=member.pk).filter(is_director=True).update(is_director=False)
    return None


@require_http_methods(["GET", "POST"])
def admin_members(request):
    if not _staff(request):
        return _deny()
    if request.method == "POST":
        try:
            body = json.loads(request.body or b"{}")
        except ValueError:
            return JsonResponse({"error": "Неправильний JSON"}, status=400)
        action = body.get("action")
        if action == "save":
            failed = _save(body.get("member") or {})
            if failed:
                return failed
        elif action == "delete":
            Member.objects.filter(pk=body.get("id")).delete()
        elif action == "order":
            for index, pk in enumerate(body.get("ids") or []):
                Member.objects.filter(pk=pk).update(order=(index + 1) * 10)
        else:
            return JsonResponse({"error": "Невідома дія"}, status=400)
    return _listing()


@require_GET
def admin_lookup(request):
    if not _staff(request):
        return _deny()
    number = request.GET.get("n", "").strip()
    if not DIGITS.match(number):
        return JsonResponse({"error": "Введіть номер свідоцтва або сертифіката цифрами"}, status=400)
    try:
        found = lookup(number)
    except RegistryError as exc:
        return JsonResponse({"error": str(exc)}, status=502)
    if not found:
        return JsonResponse({"error": f"№{number} не знайдено в реєстрі СФНУ"}, status=404)
    found["fdmu_valid_to"] = found["fdmu_valid_to"].isoformat() if found["fdmu_valid_to"] else ""
    found["url"] = Member(register_id=found["register_id"]).url
    found["exists_id"] = Member.objects.filter(sfnu_no=found["sfnu_no"]).values_list("id", flat=True).first()
    return JsonResponse({"found": found})
