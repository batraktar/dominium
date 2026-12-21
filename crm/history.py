"""Every save of an object writes what changed into its feed (ObjectEvent): price, title, address,
point, type, deal, visibility, description. A save without a signed-in user is the Realtsoft sync."""
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from house.models import Property

from .actor import current_actor
from .models_work import ObjectEvent

PLAIN = {"title": "Назва", "address": "Адреса", "area": "Площа", "rooms": "Кімнат"}


def _money(obj):
    return f"{obj.price:,.0f} {obj.price_currency or 'USD'}".replace(",", " ") if obj.price is not None else "—"


def _name(rel):
    return rel.name if rel else "—"


def diff(old: Property, new: Property) -> list[str]:
    lines = []
    if old.price != new.price or old.price_currency != new.price_currency:
        lines.append(f"Ціна: {_money(old)} → {_money(new)}")
    for field, label in PLAIN.items():
        before, after = getattr(old, field), getattr(new, field)
        if before != after:
            lines.append(f"{label}: {before or '—'} → {after or '—'}")
    if old.property_type_id != new.property_type_id:
        lines.append(f"Тип: {_name(old.property_type)} → {_name(new.property_type)}")
    if old.deal_type_id != new.deal_type_id:
        lines.append(f"Угода: {_name(old.deal_type)} → {_name(new.deal_type)}")
    if (old.latitude, old.longitude) != (new.latitude, new.longitude):
        lines.append("Точку на карті переміщено" if old.latitude else "Поставлено точку на карті")
    if old.is_archived != new.is_archived:
        lines.append("Знято з сайту" if new.is_archived else "Опубліковано на сайті")
    if (old.description or "") != (new.description or ""):
        lines.append("Змінено опис")
    return lines


@receiver(pre_save, sender=Property, dispatch_uid="crm_history_before")
def _remember(sender, instance, raw=False, **kwargs):
    if raw or not instance.pk:
        return
    instance._crm_before = Property.objects.select_related("property_type", "deal_type").filter(pk=instance.pk).first()


@receiver(post_save, sender=Property, dispatch_uid="crm_history_after")
def _record(sender, instance, created, raw=False, **kwargs):
    if raw:
        return
    actor = current_actor()
    if created:
        source = "Realtsoft" if instance.external_source == "realtsoft" and actor is None else "CRM"
        ObjectEvent.objects.create(property=instance, author=actor, kind="change" if actor else "sync",
                                   text=f"Об'єкт створено ({source})")
        return
    before = getattr(instance, "_crm_before", None)
    if before is None:
        return
    instance._crm_before = None
    lines = diff(before, instance)
    if lines:
        ObjectEvent.objects.create(property=instance, author=actor, kind="change" if actor else "sync",
                                   text="\n".join(lines))
