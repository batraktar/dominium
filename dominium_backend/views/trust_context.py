"""Live trust numbers for the homepage: only what the database can prove."""
from datetime import timedelta

from django.utils import timezone

from house.models import Property
from house.services.crm_import_policy import public_properties_queryset

WEEKS = 7  # stays after the 2026-10-11 bulk import, so the bars show real growth


def _week_label(start):
    return start.strftime("%d.%m")


def trust_context(now=None) -> dict:
    now = now or timezone.now()
    qs = public_properties_queryset(Property.objects.all())
    total = qs.count()
    added_30 = qs.filter(created_at__gte=now - timedelta(days=30)).count()
    added_7 = qs.filter(created_at__gte=now - timedelta(days=7)).count()
    weeks = []
    for i in range(WEEKS - 1, -1, -1):
        end = now - timedelta(days=7 * i)
        start = end - timedelta(days=7)
        n = qs.filter(created_at__gte=start, created_at__lt=end).count()
        weeks.append({"label": _week_label(start), "n": n})
    peak = max((w["n"] for w in weeks), default=0) or 1
    for w in weeks:
        w["h"] = round(12 + 88 * w["n"] / peak)
    return {
        "trust_total": total,
        "trust_added_30": added_30,
        "trust_added_7": added_7,
        "trust_weeks": weeks,
        "trust_has_bars": sum(w["n"] for w in weeks) > 0,
    }
