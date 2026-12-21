"""Put every client of old leads and deals into «Люди» once (by phone), so the people table holds clients too.
Safe to run again: a known phone is never added twice and a known person is never overwritten.

    python manage.py crm_people_from_leads          # does it
    python manage.py crm_people_from_leads --dry    # only counts
"""
from django.core.management.base import BaseCommand

from crm.models import Deal, Lead
from crm.people import find_by_phone, phone_key
from crm.services import remember_person


class Command(BaseCommand):
    help = "Додати клієнтів зі старих заявок і угод у «Люди» (без дублів за телефоном)."

    def add_arguments(self, parser):
        parser.add_argument("--dry", action="store_true", help="лише порахувати")

    def handle(self, *args, dry=False, **opts):
        seen, added = set(), 0
        rows = [(x.name, x.phone, x.email) for x in Lead.objects.exclude(phone="").order_by("created_at")]
        rows += [(x.client_name, x.client_phone, "") for x in Deal.objects.exclude(client_phone="").order_by("created_at")]
        for name, phone, email in rows:
            key = phone_key(phone)
            if len(key) < 9 or key in seen:
                continue
            seen.add(key)
            if find_by_phone(phone):
                continue
            added += 1
            if not dry:
                remember_person(name, phone, email)
        verb = "Буде додано" if dry else "Додано"
        self.stdout.write(f"{verb} людей: {added} (усього телефонів: {len(seen)})")
