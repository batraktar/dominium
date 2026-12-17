"""Reminders for deals: the next step a manager planned is due. Sent once per planned time."""
from .models import Deal
from .services import manager_name
from .telegram import send_to_managers


def remind_deals(now) -> int:
    due = (Deal.objects.exclude(stage__in=Deal.CLOSED)
           .filter(next_action_at__lte=now, reminded_at__isnull=True).select_related("manager", "property"))
    sent = 0
    for deal in due:
        who = manager_name(deal.manager) or "без менеджера"
        what = deal.property.title if deal.property else deal.title
        text = (f"⏰ Угода: {deal.next_action or 'наступний крок'}\n"
                f"{deal.client_name or 'Клієнт'} {deal.client_phone} · {deal.get_stage_display()} · {who}\n"
                f"{what}\nCRM DOMINIUM → Угоди").replace("\n\n", "\n")
        if send_to_managers(text):
            Deal.objects.filter(pk=deal.pk).update(reminded_at=now)
            sent += 1
    return sent
