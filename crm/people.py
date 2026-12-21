"""People of the agency in one table (house.Client): an owner can be a buyer and the other way round.
Roles are not typed in by hand, they come from what the person is tied to:
owner — an object names them (Realtsoft owner or a contact we added); client — a lead or deal has their phone."""
from django.db.models import Q

from house.models import Client

from .models import Deal, Lead
from .models_work import ObjectContact

ROLES = dict(ObjectContact.ROLE_CHOICES)


def phone_key(phone: str) -> str:
    """Last 9 digits: +380 67…, 067… and 67… are the same Ukrainian number."""
    digits = "".join(c for c in phone or "" if c.isdigit())
    return digits[-9:] if len(digits) >= 9 else digits


def normalize_phone(phone: str) -> str:
    """Ukrainian numbers in one form: 067…, 38067… and +380 67… all become +38067…"""
    digits = "".join(c for c in phone or "" if c.isdigit())
    if len(digits) == 10 and digits.startswith("0"):
        digits = "38" + digits
    elif len(digits) == 9:
        digits = "380" + digits
    return f"+{digits}" if digits else ""


def _objects(person: Client) -> list[dict]:
    rows = {p.id: {"id": p.id, "title": p.title, "role": "owner", "role_label": "Власник", "from": "realtsoft"}
            for p in person.properties.all()}
    for link in person.object_links.select_related("property"):
        rows[link.property_id] = {"id": link.property_id, "title": link.property.title, "role": link.role,
                                  "role_label": ROLES.get(link.role, link.role), "from": "crm"}
    return list(rows.values())


def _as_client(person: Client):
    key = phone_key(person.phone)
    if len(key) < 9:
        return Lead.objects.none(), Deal.objects.none()
    return (Lead.objects.filter(phone__endswith=key).order_by("-created_at"),
            Deal.objects.filter(client_phone__endswith=key).order_by("-created_at"))


def person_json(person: Client, full: bool = False) -> dict:
    objects = _objects(person)
    leads, deals = _as_client(person)
    data = {
        "id": person.id, "name": person.name, "phone": person.phone, "email": person.email,
        "telegram": person.telegram, "note": person.note, "realtsoft": bool(person.crm_id),
        "realtsoft_url": person.crm_url, "owner": bool(objects), "client": leads.exists() or deals.exists(),
        "objects": len(objects),
    }
    if full:
        data["object_list"] = objects
        data["leads"] = [{"id": x.id, "status": x.get_status_display(), "date": x.created_at.date().isoformat(),
                          "title": x.property.title if x.property else (x.message or "")[:80]} for x in leads[:20]]
        data["deals"] = [{"id": x.id, "stage": x.get_stage_display(), "title": x.title or "Угода",
                          "date": x.created_at.date().isoformat()} for x in deals[:20]]
    return data


def search(q: str = "", role: str = "", limit: int = 60) -> list[dict]:
    rows = Client.objects.prefetch_related("properties", "object_links__property").order_by("-updated_at")
    q = (q or "").strip()
    if q:
        key = phone_key(q)
        cond = Q(name__icontains=q) | Q(email__icontains=q) | Q(telegram__icontains=q)
        if len(key) >= 5:
            cond |= Q(phone__contains=key[-7:])
        rows = rows.filter(cond)
    if role == "owner":
        rows = rows.filter(Q(properties__isnull=False) | Q(object_links__isnull=False)).distinct()
    out = [person_json(p) for p in rows[: limit * 3 if role == "client" else limit]]
    if role == "client":
        out = [p for p in out if p["client"]][:limit]
    return out


def find_by_phone(phone: str):
    key = phone_key(phone)
    if len(key) < 9:
        return None
    return Client.objects.filter(phone__endswith=key).order_by("crm_id").first() or next(
        (c for c in Client.objects.exclude(phone="") if phone_key(c.phone) == key), None)


def save_person(data: dict, person: Client | None = None) -> tuple[Client, bool]:
    """Create or update; a new person whose phone is already known returns that person (no twins)."""
    if person is None and data.get("phone"):
        twin = find_by_phone(data["phone"])
        if twin:
            return twin, False
    person = person or Client()
    for field in ("name", "email", "telegram", "note"):
        if field in data:
            setattr(person, field, str(data[field] or "").strip()[: 2000 if field == "note" else 255])
    if "phone" in data:
        person.phone = normalize_phone(str(data["phone"] or ""))[:50]
    if not (person.name or person.phone):
        raise ValueError("Потрібне ім'я або телефон.")
    person.save()
    return person, True
