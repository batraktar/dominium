"""Staff-only JSON API of deals: board with stage totals, add, update, note."""
from collections import defaultdict

from django.contrib.auth import get_user_model
from django.db.models import Q
from django.http import JsonResponse
from django.views.decorators.http import require_http_methods, require_POST

from .deals import STAGES, create_deal, deal_json, update_deal
from .models import Deal, DealEvent
from .people import phone_key
from .services import manager_name
from .views import _body, _forbidden


def _summary(deals):
    totals = defaultdict(lambda: {"count": 0, "amount": 0.0, "commission": 0.0})
    for stage, amount, commission, currency in deals.values_list("stage", "amount", "commission", "currency"):
        row = totals[stage]
        row["count"] += 1
        if currency == "USD":  # sums only in dollars: no exchange rates are guessed
            row["amount"] += float(amount or 0)
            row["commission"] += float(commission or 0)
    return [{"key": k, "label": v, **totals[k]} for k, v in STAGES.items()]


@require_http_methods(["GET", "POST"])
def deals_collection(request):
    denied = _forbidden(request)
    if denied:
        return denied
    if request.method == "POST":
        data = _body(request)
        if not (data.get("lead_id") or data.get("client_name") or data.get("client_phone") or data.get("property_id")):
            return JsonResponse({"error": "Вкажіть клієнта, об'єкт або заявку."}, status=400)
        return JsonResponse(deal_json(create_deal(data, request.user)), status=201)

    deals = Deal.objects.select_related("property", "manager").prefetch_related("events__author")
    who = request.GET.get("manager", "")
    if who == "me":
        deals = deals.filter(manager=request.user)
    elif who.isdigit():
        deals = deals.filter(manager_id=int(who))
    query = request.GET.get("q", "").strip()
    if query:
        cond = (Q(title__icontains=query) | Q(client_name__icontains=query) | Q(client_phone__icontains=query)
                | Q(property__title__icontains=query) | Q(property__address__icontains=query))
        key = phone_key(query)
        if len(key) >= 5:
            cond |= Q(client_phone__contains=key)
        if query.lstrip("#").isdigit():
            cond |= Q(property_id=int(query.lstrip("#")))
        deals = deals.filter(cond)
    staff = get_user_model().objects.filter(is_staff=True, is_active=True)
    return JsonResponse({
        "summary": _summary(deals),
        "stages": [{"key": k, "label": v} for k, v in STAGES.items()],
        "managers": [{"id": u.id, "name": manager_name(u)} for u in staff],
        "results": [deal_json(d) for d in deals[:300]],
    })


@require_POST
def deal_update(request, deal_id):
    denied = _forbidden(request)
    if denied:
        return denied
    deal = Deal.objects.filter(pk=deal_id).first()
    if deal is None:
        return JsonResponse({"error": "not_found"}, status=404)
    try:
        return JsonResponse(deal_json(update_deal(deal, _body(request), request.user)))
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)


@require_POST
def deal_note(request, deal_id):
    denied = _forbidden(request)
    if denied:
        return denied
    deal = Deal.objects.filter(pk=deal_id).first()
    text = str(_body(request).get("text", "")).strip()
    if deal is None or not text:
        return JsonResponse({"error": "Порожня нотатка."}, status=400)
    DealEvent.objects.create(deal=deal, author=request.user, kind="note", text=text[:2000])
    return JsonResponse(deal_json(deal), status=201)
