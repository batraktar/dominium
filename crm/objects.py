"""Every object in one light list for the CRM «Об'єкти» map and list: no paging, a few fields each."""
from django.db.models import Count, Prefetch

from house.models import Property, PropertyImage


def _main_image(obj):
    images = list(obj.images.all())
    main = next((i for i in images if i.is_main), images[0] if images else None)
    return main.image.url if main and main.image else ""


def objects_payload():
    rows = (
        Property.objects.select_related("property_type", "deal_type")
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
        }
        for o in rows
    ]
    return {"results": items, "count": len(items)}
