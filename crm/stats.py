"""Analytics of CRM DOMINIUM over a period: where leads come from, how they move to deals,
what each manager closes. Money is summed only in dollars, other currencies are counted apart."""
from collections import Counter, defaultdict

from django.utils import timezone

from .models import Deal, Lead
from .services import manager_name

CHANNELS = dict(Lead.CHANNEL_CHOICES)


def stats_payload(days: int, now=None) -> dict:
    now = now or timezone.now()
    since = now - timezone.timedelta(days=days)
    leads = list(Lead.objects.filter(created_at__gte=since).select_related("manager"))
    deals = list(Deal.objects.filter(created_at__gte=since).select_related("manager"))
    won = [d for d in Deal.objects.filter(stage="won", closed_at__gte=since).select_related("manager")]

    sources = Counter((lead.source_label or CHANNELS.get(lead.channel, "Інше")) for lead in leads)
    to_deal = Counter((lead.source_label or CHANNELS.get(lead.channel, "Інше")) for lead in leads if lead.status == "deal")
    per_day = Counter(timezone.localtime(lead.created_at).date().isoformat() for lead in leads)
    team = defaultdict(lambda: {"leads": 0, "deals": 0, "won": 0, "commission": 0.0})
    for lead in leads:
        team[manager_name(lead.manager) or "Без менеджера"]["leads"] += 1
    for deal in deals:
        team[manager_name(deal.manager) or "Без менеджера"]["deals"] += 1
    for deal in won:
        row = team[manager_name(deal.manager) or "Без менеджера"]
        row["won"] += 1
        if deal.currency == "USD" and deal.commission:
            row["commission"] += float(deal.commission)
    lost = Counter(d.lost_reason.strip() or "Причину не вказано" for d in Deal.objects.filter(stage="lost", closed_at__gte=since))
    return {
        "days": days,
        "leads": len(leads),
        "deals": len(deals),
        "won": len(won),
        "commission_usd": sum(float(d.commission) for d in won if d.currency == "USD" and d.commission),
        "won_other_currency": sum(1 for d in won if d.currency != "USD"),
        "lead_to_deal": round(100 * sum(1 for x in leads if x.status == "deal") / len(leads)) if leads else 0,
        "sources": [{"label": k, "leads": v, "deals": to_deal.get(k, 0)} for k, v in sources.most_common()],
        "per_day": [{"day": (since + timezone.timedelta(days=i + 1)).date().isoformat(),
                     "leads": per_day.get((since + timezone.timedelta(days=i + 1)).date().isoformat(), 0)} for i in range(days)],
        "team": sorted(({"name": k, **v} for k, v in team.items()), key=lambda r: (-r["won"], -r["deals"], -r["leads"])),
        "lost_reasons": [{"label": k, "count": v} for k, v in lost.most_common(8)],
    }
