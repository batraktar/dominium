"""Admin API of the channel: what went out for an object, and the «Опублікувати» button."""
import json

from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.http import require_http_methods

from crm.services import manager_name
from house.models import Property

from . import telegram_api
from .compose import default_text
from .publish import publish


def _post_json(post):
    author = manager_name(post.author) if post.author else ""
    return {
        "id": post.id, "status": post.status, "auto": post.auto, "author": author,
        "error": post.error, "at": post.created_at.isoformat(), "message_id": post.message_id,
        "url": _message_url(post),
    }


def _message_url(post):
    channel = post.channel or ""
    if post.status != "sent" or not post.message_id or not channel.startswith("@"):
        return ""
    return f"https://t.me/{channel[1:]}/{post.message_id}"


@require_http_methods(["GET", "POST"])
def property_channel(request, property_id):
    if not (request.user.is_authenticated and request.user.is_staff):
        return JsonResponse({"error": "forbidden"}, status=403)
    prop = get_object_or_404(Property.objects.select_related("property_type", "deal_type"), pk=property_id)
    if request.method == "POST":
        try:
            payload = json.loads(request.body or b"{}")
        except ValueError:
            payload = {}
        post = publish(prop, str(payload.get("text") or ""), author=request.user)
        status = 200 if post.status == "sent" else 502
        return JsonResponse({"post": _post_json(post)}, status=status)
    return JsonResponse({
        "configured": telegram_api.is_configured(),
        "channel": telegram_api.channel_id(),
        "text": default_text(prop),
        "posts": [_post_json(p) for p in prop.channel_posts.select_related("author")[:10]],
    })
