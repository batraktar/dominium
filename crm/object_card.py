"""One object in the CRM: work fields (manager, status, commission, source, note, tags), its people
and the feed. Every change made here is written into the feed under the staff member's name."""
from decimal import Decimal, InvalidOperation

from django.contrib.auth import get_user_model

from house.models import ExternalProperty

from .models_work import ObjectContact, ObjectEvent, ObjectWork
from .people import ROLES, person_json, save_person
from .services import manager_name
from .timeline import timeline

STATUSES = dict(ObjectWork.STATUS_CHOICES)
SOURCES = dict(ObjectWork.SOURCE_CHOICES)


def _work(prop) -> ObjectWork:
    work = ObjectWork.objects.filter(property=prop).first()
    if work:
        return work
    # an object already on the site is not «not ready»: an unsaved card starts from what is true
    return ObjectWork(property=prop, source="realtsoft" if prop.external_source == "realtsoft" else "",
                      status="not_ready" if prop.is_archived else "ready")


def _people(prop) -> list[dict]:
    rows = []
    if prop.client_id:
        rows.append({**person_json(prop.client), "link_id": None, "role": "owner", "role_label": "Власник",
                     "from": "realtsoft", "link_note": ""})
    for link in prop.crm_contacts.select_related("person"):
        if link.person_id == prop.client_id:
            continue
        rows.append({**person_json(link.person), "link_id": link.id, "role": link.role,
                     "role_label": ROLES.get(link.role, link.role), "from": "crm", "link_note": link.note})
    return rows


def card_json(prop) -> dict:
    work = _work(prop)
    ext = ExternalProperty.objects.filter(property=prop).first()
    staff = get_user_model().objects.filter(is_staff=True, is_active=True).order_by("full_name", "username")
    return {
        "id": prop.id,
        "work": {
            "manager_id": work.manager_id, "status": work.status, "commission": str(work.commission or ""),
            "commission_kind": work.commission_kind, "source": work.source, "note": work.note, "tags": work.tags,
        },
        "realtsoft_manager": ext.crm_manager_name if ext else "",
        "managers": [{"id": u.id, "name": manager_name(u) or u.get_username()} for u in staff],
        "statuses": [{"id": k, "label": v} for k, v in ObjectWork.STATUS_CHOICES],
        "sources": [{"id": k, "label": v} for k, v in ObjectWork.SOURCE_CHOICES],
        "roles": [{"id": k, "label": v} for k, v in ObjectContact.ROLE_CHOICES],
        "people": _people(prop),
        "feed": timeline(prop),
    }


def _commission(value):
    if value in ("", None):
        return None
    try:
        return Decimal(str(value).replace(",", ".").replace(" ", ""))
    except InvalidOperation:
        raise ValueError("Комісія — це число.")


def update_work(prop, data: dict, user) -> None:
    work = _work(prop)
    lines = []
    if "status" in data and data["status"] in STATUSES and data["status"] != work.status:
        lines.append(f"Статус: {STATUSES.get(work.status)} → {STATUSES[data['status']]}")
        work.status = data["status"]
    if "manager_id" in data:
        new = get_user_model().objects.filter(pk=data["manager_id"], is_staff=True).first() if data["manager_id"] else None
        if (new.id if new else None) != work.manager_id:
            lines.append(f"Відповідальний: {manager_name(new) if new else 'нікого'}")
            work.manager = new
    if "commission" in data or "commission_kind" in data:
        value = _commission(data.get("commission", work.commission))
        kind = data.get("commission_kind", work.commission_kind)
        if kind not in ("percent", "fixed"):
            kind = "percent"
        if value != work.commission or kind != work.commission_kind:
            lines.append(f"Комісія: {value if value is not None else '—'} {'%' if kind == 'percent' else ''}".strip())
            work.commission, work.commission_kind = value, kind
    if "source" in data and data["source"] in SOURCES and data["source"] != work.source:
        lines.append(f"Джерело: {SOURCES[data['source']]}")
        work.source = data["source"]
    if "note" in data and str(data["note"] or "") != work.note:
        lines.append("Змінено замітку")
        work.note = str(data["note"] or "")[:4000]
    if "tags" in data and isinstance(data["tags"], list):
        tags = sorted({str(t).strip()[:40] for t in data["tags"] if str(t).strip()})[:20]
        if tags != sorted(work.tags or []):
            lines.append("Теги: " + (", ".join(tags) or "—"))
            work.tags = tags
    work.save()
    if lines:
        kind = "status" if lines[0].startswith("Статус") else "change"
        ObjectEvent.objects.create(property=prop, author=user, kind=kind, text="\n".join(lines))


def add_person(prop, data: dict, user) -> None:
    role = data.get("role") if data.get("role") in ROLES else "owner"
    if data.get("person_id"):
        from house.models import Client
        person = Client.objects.get(pk=data["person_id"])
    else:
        person, _ = save_person(data)
    link, created = ObjectContact.objects.get_or_create(
        property=prop, person=person, defaults={"role": role, "note": str(data.get("note") or "")[:200], "created_by": user})
    if not created and link.role != role:
        link.role = role
        link.save(update_fields=["role"])
    ObjectEvent.objects.create(property=prop, author=user, kind="people",
                               text=f"{ROLES[role]}: {person.name or person.phone}")


def remove_person(prop, link_id: int, user) -> None:
    link = prop.crm_contacts.select_related("person").get(pk=link_id)
    ObjectEvent.objects.create(property=prop, author=user, kind="people",
                               text=f"Прибрано: {link.person.name or link.person.phone} ({ROLES.get(link.role, '')})")
    link.delete()


def add_note(prop, text: str, user) -> None:
    text = (text or "").strip()
    if not text:
        raise ValueError("Порожня замітка.")
    ObjectEvent.objects.create(property=prop, author=user, kind="note", text=text[:4000])
