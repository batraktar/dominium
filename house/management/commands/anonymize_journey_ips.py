import ipaddress

from django.core.management.base import BaseCommand
from django.utils import timezone

from house.models import JourneySession


def anonymize_ip(value):
    address = ipaddress.ip_address(value)
    prefix = 24 if address.version == 4 else 48
    return str(ipaddress.ip_network(f"{address}/{prefix}", strict=False).network_address)


class Command(BaseCommand):
    help = "Anonymize raw journey IP addresses older than the retention window."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=30)
        parser.add_argument("--purge-days", type=int, default=365,
                            help="Delete visits older than this (the privacy policy promises 12 months).")

    def handle(self, *args, **options):
        cutoff = timezone.now() - timezone.timedelta(days=max(1, options["days"]))
        updated = 0
        for session in JourneySession.objects.filter(last_seen_at__lt=cutoff).exclude(ip_address__isnull=True):
            masked = anonymize_ip(session.ip_address)
            if str(session.ip_address) != masked:
                session.ip_address = masked
                session.save(update_fields=["ip_address"])
                updated += 1
        purge_before = timezone.now() - timezone.timedelta(days=max(31, options["purge_days"]))
        purged, _ = JourneySession.objects.filter(last_seen_at__lt=purge_before).delete()
        self.stdout.write(self.style.SUCCESS(f"Anonymized {updated} journey IP addresses, deleted {purged} old rows."))
