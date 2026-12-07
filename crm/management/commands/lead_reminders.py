"""Telegram reminders for managers: a planned next step is due, or a new lead waits too long.

Runs every 10 minutes from a systemd timer on the server.
"""
from django.core.management.base import BaseCommand
from django.utils import timezone

from crm.models import Lead
from crm.services import manager_name
from crm.telegram import send_to_managers

WAIT_HOURS = 2


def _who(lead):
    who = manager_name(lead.manager) or lead.crm_manager_name or "без менеджера"
    return f"{lead.name or 'Без імені'} {lead.phone} · {who}"


class Command(BaseCommand):
    help = "Надіслати нагадування по заявках у Telegram"

    def handle(self, *args, **options):
        now = timezone.now()
        open_leads = Lead.objects.exclude(status__in=["deal", "lost"]).select_related("manager")
        due = open_leads.filter(next_action_at__lte=now, reminded_at__isnull=True)
        waiting = open_leads.filter(status="new", nudged_at__isnull=True,
                                    created_at__lte=now - timezone.timedelta(hours=WAIT_HOURS))
        sent = 0
        for lead in due:
            step = lead.next_action or "наступний крок"
            if send_to_managers(f"⏰ Нагадування: {step}\n{_who(lead)}\nАдмінка → Заявки"):
                Lead.objects.filter(pk=lead.pk).update(reminded_at=now)
                sent += 1
        for lead in waiting:
            if send_to_managers(f"🔔 Заявка чекає відповіді понад {WAIT_HOURS} год\n{_who(lead)}\nАдмінка → Заявки"):
                Lead.objects.filter(pk=lead.pk).update(nudged_at=now)
                sent += 1
        self.stdout.write(f"Надіслано нагадувань: {sent}")
