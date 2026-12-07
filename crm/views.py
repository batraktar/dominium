"""Staff-only JSON API of the leads inbox: list with counts, add, update, note."""
import json
from collections import Counter

from django.contrib.auth import get_user_model
from django.db.models import Q
from django.http import JsonResponse
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.views.decorators.http import require_http_methods, require_POST

from house.models import JourneyEvent

from .models import Lead, LeadNote
from .services import _normalize_phone, lead_json, manager_name

STATUSES = dict(Lead.STATUS_CHOICES)
CHANNELS = dict(Lead.CHANNEL_CHOICES)


def _forbidden(request):
    if request.user.is_authenticated and request.user.is_staff:
        return None
    return JsonResponse({"error": "forbidden"}, status=403)


def _body(request):
    try:
        return json.loads(request.body or b"{}")
    except ValueError:
        return {}


def _summary(leads):
    by_status = Counter(leads.values_list("status", flat=True))
    by_source = Counter()
    deals = Counter()
    for lead in leads.only("source_label", "channel", "status"):
        label = lead.source_label or CHANNELS.get(lead.channel, "Інше")
        by_source[label] += 1
        deals[label] += lead.status == "deal"
    since = timezone.now() - timezone.timedelta(days=30)
    calls = JourneyEvent.objects.filter(event_type="contact_click", created_at__gte=since).count()
    return {
        "status": [{"key": k, "label": v, "count": by_status.get(k, 0)} for k, v in STATUSES.items()],
        "sources": [{"label": k, "count": v, "deals": deals[k]} for k, v in by_source.most_common(8)],
        "contact_clicks_30d": calls,
        "overdue": leads.filter(next_action_at__lt=timezone.now()).exclude(status__in=["deal", "lost"]).count(),
    }


@require_http_methods(["GET", "POST"])
def leads_collection(request):
    denied = _forbidden(request)
    if denied:
        return denied
    if request.method == "POST":
        data = _body(request)
        phone = _normalize_phone(data.get("phone", ""))
        if not phone and not data.get("name"):
            return JsonResponse({"error": "Вкажіть ім'я або телефон."}, status=400)
        channel = data.get("channel") if data.get("channel") in CHANNELS else "phone"
        lead = Lead.objects.create(
            name=str(data.get("name", ""))[:150], phone=phone, message=str(data.get("message", "")),
            channel=channel, source_label=CHANNELS[channel], manager=request.user,
        )
        return JsonResponse(lead_json(lead), status=201)

    leads = Lead.objects.select_related("property", "manager").prefetch_related("notes__author")
    status = request.GET.get("status", "")
    if status in STATUSES:
        filtered = leads.filter(status=status)
    elif status == "open":
        filtered = leads.exclude(status__in=["deal", "lost"])
    else:
        filtered = leads
    query = request.GET.get("q", "").strip()
    if query:
        filtered = filtered.filter(Q(name__icontains=query) | Q(phone__icontains=query) | Q(message__icontains=query))
    staff = get_user_model().objects.filter(is_staff=True, is_active=True)
    return JsonResponse({
        "summary": _summary(Lead.objects.all()),
        "managers": [{"id": u.id, "name": manager_name(u)} for u in staff],
        "statuses": [{"key": k, "label": v} for k, v in STATUSES.items()],
        "channels": [{"key": k, "label": v} for k, v in CHANNELS.items()],
        "results": [lead_json(lead) for lead in filtered[:200]],
    })


@require_POST
def lead_update(request, lead_id):
    denied = _forbidden(request)
    if denied:
        return denied
    lead = Lead.objects.filter(pk=lead_id).first()
    if lead is None:
        return JsonResponse({"error": "not_found"}, status=404)
    data = _body(request)
    if data.get("status") in STATUSES:
        lead.status = data["status"]
    if "manager_id" in data:
        lead.manager = get_user_model().objects.filter(pk=data["manager_id"], is_staff=True).first()
    if "next_action_at" in data:
        when = parse_datetime(data["next_action_at"] or "")
        if when and timezone.is_naive(when):
            when = timezone.make_aware(when)
        lead.next_action_at, lead.reminded_at = when, None
    for field, limit in (("next_action", 200), ("lost_reason", 200)):
        if field in data:
            setattr(lead, field, str(data[field])[:limit])
    lead.save()
    return JsonResponse(lead_json(lead))


@require_POST
def lead_note(request, lead_id):
    denied = _forbidden(request)
    if denied:
        return denied
    lead = Lead.objects.filter(pk=lead_id).first()
    text = str(_body(request).get("text", "")).strip()
    if lead is None or not text:
        return JsonResponse({"error": "Порожня нотатка."}, status=400)
    LeadNote.objects.create(lead=lead, author=request.user, text=text[:2000])
    return JsonResponse(lead_json(lead), status=201)
