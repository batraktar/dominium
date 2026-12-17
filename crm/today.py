"""«Сьогодні» of CRM DOMINIUM: what a manager has to do now — overdue and today's steps of leads
and deals, new leads nobody answered, deals with no next step."""
from datetime import datetime, time

from django.utils import timezone

from .models import Deal, Lead
from .services import manager_name

WAIT_HOURS = 2


def _end_of_today(now):
    local = timezone.localtime(now)
    return timezone.make_aware(datetime.combine(local.date(), time.max))


def _lead_item(lead, now):
    return {"kind": "lead", "id": lead.id, "who": lead.name or lead.phone or "Без імені", "phone": lead.phone,
            "what": lead.next_action or "Зв'язатися з клієнтом", "at": lead.next_action_at.isoformat() if lead.next_action_at else None,
            "overdue": bool(lead.next_action_at and lead.next_action_at < now), "manager": manager_name(lead.manager),
            "stage": lead.get_status_display()}


def _deal_item(deal, now):
    return {"kind": "deal", "id": deal.id, "who": deal.client_name or deal.client_phone or "Клієнт", "phone": deal.client_phone,
            "what": deal.next_action or "Наступний крок", "at": deal.next_action_at.isoformat() if deal.next_action_at else None,
            "overdue": bool(deal.next_action_at and deal.next_action_at < now), "manager": manager_name(deal.manager),
            "stage": deal.get_stage_display()}


def today_payload(user, mine: bool, now=None) -> dict:
    now = now or timezone.now()
    end = _end_of_today(now)
    leads = Lead.objects.exclude(status__in=["deal", "lost"]).select_related("manager")
    deals = Deal.objects.exclude(stage__in=Deal.CLOSED).select_related("manager")
    if mine:
        leads, deals = leads.filter(manager=user), deals.filter(manager=user)
    steps = [_lead_item(x, now) for x in leads.filter(next_action_at__lte=end)]
    steps += [_deal_item(x, now) for x in deals.filter(next_action_at__lte=end)]
    steps.sort(key=lambda s: s["at"] or "")
    waiting = leads.filter(status="new", created_at__lte=now - timezone.timedelta(hours=WAIT_HOURS)).order_by("created_at")
    no_step = deals.filter(next_action_at__isnull=True).order_by("-updated_at")[:20]
    return {
        "steps": steps,
        "overdue": sum(1 for s in steps if s["overdue"]),
        "waiting": [_lead_item(x, now) | {"what": f"Чекає відповіді з {timezone.localtime(x.created_at):%d.%m %H:%M}"} for x in waiting[:20]],
        "waiting_count": waiting.count(),
        "no_step": [_deal_item(x, now) | {"what": "Немає наступного кроку"} for x in no_step],
        "new_today": Lead.objects.filter(created_at__gte=timezone.make_aware(datetime.combine(timezone.localtime(now).date(), time.min))).count(),
    }
