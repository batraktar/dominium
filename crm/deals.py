"""Deals: serialize, create from a lead or by hand, move between stages with a history entry."""
from decimal import Decimal, InvalidOperation

from django.contrib.auth import get_user_model
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime

from house.models import Property

from .models import Deal, DealEvent, Lead
from .services import _normalize_phone, manager_name, remember_person

STAGES = dict(Deal.STAGE_CHOICES)


def _money(value):
    if value in (None, ""):
        return None
    try:
        amount = Decimal(str(value).replace(" ", "").replace(",", "."))
    except InvalidOperation:
        return None
    return amount if amount >= 0 else None


def deal_json(deal: Deal) -> dict:
    prop = deal.property
    return {
        "id": deal.id,
        "title": deal.title,
        "kind": deal.kind,
        "stage": deal.stage,
        "stage_label": deal.get_stage_display(),
        "client_name": deal.client_name,
        "client_phone": deal.client_phone,
        "property": {"id": prop.id, "title": prop.title, "url": prop.get_absolute_url()} if prop else None,
        "lead_id": deal.lead_id,
        "manager_id": deal.manager_id,
        "manager": manager_name(deal.manager),
        "amount": float(deal.amount) if deal.amount is not None else None,
        "currency": deal.currency,
        "commission": float(deal.commission) if deal.commission is not None else None,
        "expected_close": deal.expected_close.isoformat() if deal.expected_close else None,
        "next_action": deal.next_action,
        "next_action_at": deal.next_action_at.isoformat() if deal.next_action_at else None,
        "lost_reason": deal.lost_reason,
        "closed_at": deal.closed_at.isoformat() if deal.closed_at else None,
        "created_at": deal.created_at.isoformat(),
        "events": [
            {"kind": e.kind, "text": e.text, "author": manager_name(e.author), "created_at": e.created_at.isoformat()}
            for e in deal.events.all()
        ],
    }


def _currency(data: dict, prop) -> str:
    """The currency typed in, else the object's own one when its price is taken (a price in hryvnias is not dollars)."""
    known = dict(Deal.CURRENCY_CHOICES)
    if data.get("currency") in known:
        return data["currency"]
    if data.get("amount") in (None, "") and prop and prop.price_currency in known:
        return prop.price_currency
    return "USD"


def create_deal(data: dict, user) -> Deal:
    """From a lead (copies client, object and manager) or from the form fields."""
    lead = Lead.objects.filter(pk=data.get("lead_id")).first() if data.get("lead_id") else None
    prop = Property.objects.filter(pk=data.get("property_id")).first() if data.get("property_id") else None
    prop = prop or (lead.property if lead else None)
    deal = Deal.objects.create(
        title=str(data.get("title") or (prop.title if prop else ""))[:200],
        kind=data.get("kind") if data.get("kind") in dict(Deal.KIND_CHOICES) else "sale",
        client_name=str(data.get("client_name") or (lead.name if lead else ""))[:150],
        client_phone=_normalize_phone(data.get("client_phone") or (lead.phone if lead else "")),
        property=prop,
        lead=lead,
        manager=(lead.manager if lead and lead.manager else user),
        amount=_money(data.get("amount")) if data.get("amount") not in (None, "") else (prop.price if prop else None),
        currency=_currency(data, prop),
    )
    DealEvent.objects.create(deal=deal, author=user, kind="created", text="Угоду створено" + (" із заявки" if lead else ""))
    remember_person(deal.client_name, deal.client_phone)
    if lead and lead.status != "deal":
        lead.status = "deal"
        lead.save(update_fields=["status", "updated_at"])
    return deal


def _attach_object(deal: Deal, property_id, user) -> None:
    """Tie the deal to an object by its number (or untie with an empty value), with a line in the history."""
    wanted = str(property_id or "").strip().lstrip("#")
    prop = Property.objects.filter(pk=int(wanted)).first() if wanted.isdigit() else None
    if wanted and prop is None:
        raise ValueError(f"Об'єкт #{wanted} не знайдено.")
    if (prop.id if prop else None) == deal.property_id:
        return
    deal.property = prop
    if prop and not deal.title:
        deal.title = prop.title[:200]
    if prop and deal.amount is None and prop.price is not None:  # the asking price is the first guess of the sum
        deal.amount = prop.price
        deal.currency = prop.price_currency if prop.price_currency in dict(Deal.CURRENCY_CHOICES) else deal.currency
    DealEvent.objects.create(deal=deal, author=user, kind="note",
                             text=f"Об'єкт: #{prop.id} {prop.title}" if prop else "Об'єкт відв'язано")


def update_deal(deal: Deal, data: dict, user) -> Deal:
    if "property_id" in data:  # first: an unknown number stops the save before anything is written
        _attach_object(deal, data["property_id"], user)
    stage = data.get("stage")
    if stage in STAGES and stage != deal.stage:
        DealEvent.objects.create(
            deal=deal, author=user, kind="stage", text=f"{deal.get_stage_display()} → {STAGES[stage]}"
        )
        deal.stage = stage
        deal.closed_at = timezone.now() if stage in Deal.CLOSED else None
    if "manager_id" in data:
        deal.manager = get_user_model().objects.filter(pk=data["manager_id"], is_staff=True).first()
    for field in ("amount", "commission"):
        if field in data:
            setattr(deal, field, _money(data[field]))
    if data.get("currency") in dict(Deal.CURRENCY_CHOICES):
        deal.currency = data["currency"]
    if "expected_close" in data:
        deal.expected_close = parse_date(data["expected_close"] or "")
    if "next_action_at" in data:
        when = parse_datetime(data["next_action_at"] or "")
        deal.next_action_at = timezone.make_aware(when) if when and timezone.is_naive(when) else when
        deal.reminded_at = None
    for field, limit in (("title", 200), ("next_action", 200), ("lost_reason", 200), ("client_name", 150)):
        if field in data:
            setattr(deal, field, str(data[field])[:limit])
    if "client_phone" in data:
        deal.client_phone = _normalize_phone(data["client_phone"])
    deal.save()
    return deal
