"""JSON for the CRM DOMINIUM app: the «Сьогодні» screen and analytics. Staff only."""
from django.http import JsonResponse
from django.views.decorators.http import require_GET

from .objects import objects_payload
from .stats import stats_payload
from .today import today_payload
from .views import _forbidden


@require_GET
def crm_today(request):
    denied = _forbidden(request)
    if denied:
        return denied
    return JsonResponse(today_payload(request.user, mine=request.GET.get("mine") == "1"))


@require_GET
def crm_stats(request):
    denied = _forbidden(request)
    if denied:
        return denied
    try:
        days = min(max(int(request.GET.get("days", 30)), 7), 365)
    except ValueError:
        days = 30
    return JsonResponse(stats_payload(days))


@require_GET
def crm_objects(request):
    denied = _forbidden(request)
    if denied:
        return denied
    return JsonResponse(objects_payload())
