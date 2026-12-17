"""Telegram reminders for managers: a planned next step of a lead or a deal is due, or a new lead waits too long.

Runs every 10 minutes from a systemd timer on the server.
"""
from django.core.management.base import BaseCommand
from django.utils import timezone

from crm.models import Lead
from crm.services import manager_name
from crm.deal_reminders import remind_deals
from crm.telegram import send_to_managers

WAIT_HOURS = 2


def _send(lead, text):
    """Into the client's topic of the managers' group when the lead came from the bot, else the old chats."""
    from channel.team import notify_lead  # lazy: channel imports crm

    return notify_lead(lead, text) or send_to_managers(text)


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
            if _send(lead, f"⏰ Нагадування: {step}\n{_who(lead)}\nCRM DOMINIUM → Заявки"):
                Lead.objects.filter(pk=lead.pk).update(reminded_at=now)
                sent += 1
        for lead in waiting:
            if _send(lead, f"🔔 Заявка чекає відповіді понад {WAIT_HOURS} год\n{_who(lead)}\nCRM DOMINIUM → Заявки"):
                Lead.objects.filter(pk=lead.pk).update(nudged_at=now)
                sent += 1
        sent += remind_deals(now)
        self.stdout.write(f"Надіслано нагадувань: {sent}")
