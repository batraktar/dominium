"""The feed of one object, newest first: our changes and notes, Realtsoft sync, people added,
and the leads and deals about this object with their own steps."""
from .models import DealEvent
from .models_work import ObjectEvent
from .services import manager_name

KINDS = dict(ObjectEvent.KIND_CHOICES)


def _who(user, kind):
    if user:
        return manager_name(user) or user.get_username()
    return "Realtsoft (нічна синхронізація)" if kind == "sync" else "Система"


def timeline(prop, limit: int = 80) -> list[dict]:
    rows = [
        {"at": e.created_at.isoformat(), "kind": e.kind, "kind_label": KINDS.get(e.kind, e.kind),
         "who": _who(e.author, e.kind), "text": e.text}
        for e in prop.crm_events.select_related("author")[:limit]
    ]
    for lead in prop.leads.all()[:30]:
        rows.append({"at": lead.created_at.isoformat(), "kind": "lead", "kind_label": "Заявка",
                     "who": lead.name or lead.phone or "Клієнт",
                     "text": f"Заявка · {lead.get_status_display()}" + (f"\n{lead.message[:200]}" if lead.message else ""),
                     "link": {"tab": "leads", "id": lead.id}})
    deals = list(prop.deals.all()[:20])
    for deal in deals:
        rows.append({"at": deal.created_at.isoformat(), "kind": "deal", "kind_label": "Угода",
                     "who": deal.client_name or deal.client_phone or "Клієнт",
                     "text": f"Угода «{deal.title or 'без назви'}» · {deal.get_stage_display()}",
                     "link": {"tab": "deals", "id": deal.id}})
    for ev in DealEvent.objects.filter(deal__in=deals).select_related("author", "deal")[:60]:
        rows.append({"at": ev.created_at.isoformat(), "kind": "deal", "kind_label": "Угода",
                     "who": _who(ev.author, "deal"), "text": f"{ev.deal.title or 'Угода'}: {ev.text}"})
    rows.sort(key=lambda r: r["at"], reverse=True)
    return rows[:limit]
