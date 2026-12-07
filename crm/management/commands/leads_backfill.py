"""One-off: turn past site requests (stored only as visit events) into leads."""
from django.core.management.base import BaseCommand

from crm.models import Lead
from dominium_backend.views.lead_source import source_label
from house.models import JourneyEvent


class Command(BaseCommand):
    help = "Створити заявки з минулих подій «Заявка» на сайті"

    def handle(self, *args, **options):
        events = (JourneyEvent.objects.filter(event_type="consultation")
                  .exclude(session__customer_phone="").select_related("session", "property")
                  .order_by("created_at"))
        made = 0
        for event in events:
            session = event.session
            if Lead.objects.filter(journey_session=session).exists():
                continue
            lead = Lead.objects.create(
                name=session.customer_name, phone=session.customer_phone, email=session.customer_email,
                message="Відновлено з історії візитів: текст заявки був лише в Telegram.",
                channel="site_form", property=event.property, journey_session=session,
                source_label=source_label(session.utm_source, session.referrer_host),
                utm_source=session.utm_source, utm_medium=session.utm_medium, utm_campaign=session.utm_campaign,
            )
            Lead.objects.filter(pk=lead.pk).update(created_at=event.created_at)
            made += 1
        self.stdout.write(f"Створено заявок: {made}")
