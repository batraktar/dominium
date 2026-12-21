"""Search of «Люди» with honest totals: owners, clients (anyone whose phone wrote, called or has a deal)
or everyone, a page at a time. Before, «Клієнти» looked only at the first 180 rows and showed 0."""
from django.db.models import Q

from house.models import Client

from .models import Deal, Lead
from .people import person_json, phone_key

PAGE = 60


def client_keys() -> set[str]:
    phones = list(Lead.objects.exclude(phone="").values_list("phone", flat=True))
    phones += list(Deal.objects.exclude(client_phone="").values_list("client_phone", flat=True))
    return {key for key in map(phone_key, phones) if len(key) >= 9}


def _filtered(q: str, role: str):
    rows = Client.objects.all()
    q = (q or "").strip()
    if q:
        key = phone_key(q)
        cond = Q(name__icontains=q) | Q(email__icontains=q) | Q(telegram__icontains=q) | Q(note__icontains=q)
        if len(key) >= 5:
            cond |= Q(phone__contains=key[-7:])
        rows = rows.filter(cond)
    if role == "owner":
        rows = rows.filter(Q(properties__isnull=False) | Q(object_links__isnull=False))
    elif role == "client":
        keys = client_keys()
        ids = [c.id for c in rows.exclude(phone="").only("id", "phone") if phone_key(c.phone) in keys]
        rows = Client.objects.filter(id__in=ids)
    return rows.distinct()


def search_page(q: str = "", role: str = "", limit: int = PAGE) -> dict:
    limit = max(1, min(int(limit or PAGE), 600))
    rows = _filtered(q, role)
    page = rows.prefetch_related("properties", "object_links__property").order_by("-updated_at")[:limit]
    return {"results": [person_json(p) for p in page], "total": rows.count()}
