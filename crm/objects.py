"""Every object in one light list for the CRM «Об'єкти» map and list: no paging, a few fields each."""
from django.db.models import Count, Prefetch

from house.models import Property, PropertyImage

from .models_work import ObjectWork
from .services import manager_name

WORK = dict(ObjectWork.STATUS_CHOICES)


def _work(obj):
    """CRM work status, the agent on it and the owner's contacts, for list chips, «Мої» and search by phone."""
    work = getattr(obj, "crm_work", None)
    owner = obj.client
    return {
        "work": work.status if work else "",
        "work_label": WORK.get(work.status, "") if work else "",
        "manager_id": work.manager_id if work else None,
        "manager": manager_name(work.manager) if work and work.manager else "",
        "owner": owner.name if owner else "",
        "owner_phone": owner.phone if owner else "",
    }


def _main_image(obj):
    images = list(obj.images.all())
    main = next((i for i in images if i.is_main), images[0] if images else None)
    return main.image.url if main and main.image else ""


def objects_payload():
    rows = (
        Property.objects.select_related("property_type", "deal_type", "client", "crm_work__manager")
        .annotate(photos=Count("images", distinct=True))
        .prefetch_related(Prefetch("images", queryset=PropertyImage.objects.order_by("sort_order", "-id")))
        .order_by("-created_at")
    )
    items = [
        {
            "id": o.id,
            "title": o.title,
            "address": o.address,
            "price": float(o.price) if o.price is not None else None,
            "currency": o.price_currency or "USD",
            "area": o.area,
            "rooms": o.rooms,
            "lat": o.latitude,
            "lng": o.longitude,
            "type": o.property_type.name if o.property_type else "",
            "deal": o.deal_type.name if o.deal_type else "",
            "archived": o.is_archived,
            "source": o.external_source or "",
            "photos": o.photos,
            "img": _main_image(o),
            "slug": o.slug,
            "created": o.created_at.date().isoformat() if o.created_at else "",
            **_work(o),
        }
        for o in rows
    ]
    return {"results": items, "count": len(items)}
