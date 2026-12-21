"""Staff JSON for people and one object's CRM card: work fields, people, notes, feed."""
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_http_methods

from house.models import Client, Property

from . import object_card, people, people_search
from .models_work import ObjectContact
from .views import _body, _forbidden


def _fail(error):
    return JsonResponse({"error": str(error)}, status=400)


@require_http_methods(["GET", "POST"])
def people_collection(request):
    denied = _forbidden(request)
    if denied:
        return denied
    if request.method == "GET":
        try:
            limit = int(request.GET.get("limit") or people_search.PAGE)
        except ValueError:
            limit = people_search.PAGE
        return JsonResponse(people_search.search_page(request.GET.get("q", ""), request.GET.get("role", ""), limit))
    try:
        person, created = people.save_person(_body(request))
    except ValueError as error:
        return _fail(error)
    return JsonResponse({"person": people.person_json(person, full=True), "created": created},
                        status=201 if created else 200)


@require_http_methods(["GET", "PATCH"])
def person_detail(request, person_id):
    denied = _forbidden(request)
    if denied:
        return denied
    person = get_object_or_404(Client, pk=person_id)
    if request.method == "PATCH":
        try:
            person, _ = people.save_person(_body(request), person)
        except ValueError as error:
            return _fail(error)
    return JsonResponse(people.person_json(person, full=True))


@require_http_methods(["GET", "PATCH"])
def object_card_view(request, object_id):
    denied = _forbidden(request)
    if denied:
        return denied
    prop = get_object_or_404(Property, pk=object_id)
    if request.method == "PATCH":
        try:
            object_card.update_work(prop, _body(request), request.user)
        except ValueError as error:
            return _fail(error)
    return JsonResponse(object_card.card_json(prop))


@require_http_methods(["POST", "DELETE"])
def object_people(request, object_id, link_id=None):
    denied = _forbidden(request)
    if denied:
        return denied
    prop = get_object_or_404(Property, pk=object_id)
    try:
        if request.method == "DELETE":
            object_card.remove_person(prop, link_id, request.user)
        else:
            object_card.add_person(prop, _body(request), request.user)
    except ValueError as error:
        return _fail(error)
    except (Client.DoesNotExist, ObjectContact.DoesNotExist):
        return _fail("Людину не знайдено.")
    return JsonResponse(object_card.card_json(prop))


@require_http_methods(["POST"])
def object_note(request, object_id):
    denied = _forbidden(request)
    if denied:
        return denied
    prop = get_object_or_404(Property, pk=object_id)
    try:
        object_card.add_note(prop, _body(request).get("text", ""), request.user)
    except ValueError as error:
        return _fail(error)
    return JsonResponse(object_card.card_json(prop))
