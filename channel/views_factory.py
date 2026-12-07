"""Admin tab «Telegram»: the factory rules, today's slots, the queue, the history and
«publish the next one now». Staff only."""
import json

from django.http import JsonResponse
from django.views.decorators.http import require_http_methods

from crm.services import manager_name

from . import client_api, telegram_api
from .models import WEEKDAYS, BotChat, ChannelPost, ChannelSettings, TeamGroup
from .picker import queue
from .publish import publish_item
from .schedule import day_plan, parse_times

BOOLS = ("autopost", "post_objects", "post_articles", "post_news")
NUMBERS = {"max_per_day": (1, 24), "object_days": (1, 60), "article_days": (1, 365), "telegraph_share": (0, 100),
           "random_minutes": (0, 59), "news_days": (1, 14)}


def _staff(request):
    return request.user.is_authenticated and request.user.is_staff


def _settings_json(cfg):
    data = {f: getattr(cfg, f) for f in (*BOOLS, *NUMBERS, "times", "weekdays", "telegraph_author", "news_sources")}
    data["telegraph_ready"] = bool(cfg.telegraph_token)
    return data


def _item_json(entry):
    item = entry["item"]
    if entry["kind"] == "news":
        return {"kind": "news", "id": item.id, "title": item.title, "url": item.url, "image": item.image_url,
                "date": item.published_at.isoformat(), "telegraph": False, "source": item.source}
    if entry["kind"] == "object":
        photo = next((i.image.url for i in item.images.all() if i.image), "")
        return {"kind": "object", "id": item.id, "title": item.title, "url": item.get_absolute_url(),
                "image": photo, "date": item.created_at.isoformat(), "telegraph": False}
    return {"kind": "article", "id": item.id, "title": item.title, "url": item.get_absolute_url(),
            "image": item.cover_image.url if item.cover_image else "",
            "date": item.published_at.isoformat() if item.published_at else "", "telegraph": entry["telegraph"]}


def post_json(post):
    channel = post.channel or ""
    url = f"https://t.me/{channel[1:]}/{post.message_id}" if post.status == "sent" and post.message_id and channel.startswith("@") else ""
    return {"id": post.id, "kind": post.kind, "title": post.target_title(), "status": post.status, "auto": post.auto,
            "slot": post.slot, "author": manager_name(post.author) if post.author else "", "error": post.error,
            "at": post.created_at.isoformat(), "url": url, "telegraph_url": post.telegraph_url}


def _bot_json(cfg):
    groups = TeamGroup.objects.filter(active=True).order_by("-seen_at")[:10]
    return {"ready": bool(client_api.token()), "username": client_api.username(),
            "team": {"id": cfg.team_chat_id, "title": cfg.team_title} if cfg.team_chat_id else None,
            "groups": [{"id": g.chat_id, "title": g.title, "is_forum": g.is_forum,
                        "can_manage_topics": g.can_manage_topics} for g in groups],
            "clients": BotChat.objects.count(), "with_phone": BotChat.objects.exclude(lead__phone="").filter(
                lead__isnull=False).count()}


def _state():
    cfg = ChannelSettings.load()
    posts = ChannelPost.objects.select_related("property", "article", "news", "author")[:30]
    return {
        "configured": telegram_api.is_configured(), "channel": telegram_api.channel_id(),
        "settings": _settings_json(cfg), "today": day_plan(cfg), "bot": _bot_json(cfg),
        "queue": [_item_json(e) for e in queue(cfg, 8)], "posts": [post_json(p) for p in posts],
        "sent_total": ChannelPost.objects.filter(status="sent").count(),
    }


@require_http_methods(["GET", "POST"])
def factory(request):
    if not _staff(request):
        return JsonResponse({"error": "forbidden"}, status=403)
    if request.method == "POST":
        try:
            data = json.loads(request.body or b"{}")
        except ValueError:
            return JsonResponse({"errors": {"body": "Некоректний JSON."}}, status=400)
        cfg = ChannelSettings.load()
        errors = {}
        for f in BOOLS:
            if f in data:
                setattr(cfg, f, bool(data[f]))
        for f, (lo, hi) in NUMBERS.items():
            if f in data:
                try:
                    value = int(data[f])
                    if not lo <= value <= hi:
                        raise ValueError
                    setattr(cfg, f, value)
                except (TypeError, ValueError):
                    errors[f] = f"Число від {lo} до {hi}."
        if "times" in data:
            times = parse_times(str(data["times"]))
            if times:
                cfg.times = ",".join(times)
            else:
                errors["times"] = "Вкажіть хоча б один час, напр. 10:00, 19:00."
        if "weekdays" in data:
            days = "".join(d for d in WEEKDAYS if d in str(data["weekdays"]))
            if days:
                cfg.weekdays = days
            else:
                errors["weekdays"] = "Оберіть хоча б один день."
        if "news_sources" in data:
            lines = [u.strip() for u in str(data["news_sources"]).splitlines() if u.strip()]
            if any(not u.startswith(("http://", "https://")) for u in lines):
                errors["news_sources"] = "Кожен рядок: адреса RSS, що починається з https://"
            else:
                cfg.news_sources = "\n".join(lines)
        if "team_chat_id" in data:
            group = TeamGroup.objects.filter(chat_id=data["team_chat_id"] or 0, active=True).first()
            if data["team_chat_id"] in (None, "", 0):
                cfg.team_chat_id, cfg.team_title = None, ""
            elif not group or not group.is_forum:
                errors["team_chat_id"] = "Оберіть групу з увімкненими темами, де бот адміністратор."
            else:
                cfg.team_chat_id, cfg.team_title = group.chat_id, group.title
        if "telegraph_author" in data and str(data["telegraph_author"]).strip():
            cfg.telegraph_author = str(data["telegraph_author"]).strip()[:100]
        if errors:
            return JsonResponse({"errors": errors}, status=400)
        cfg.save()
    return JsonResponse(_state())


@require_http_methods(["POST"])
def publish_next(request):
    if not _staff(request):
        return JsonResponse({"error": "forbidden"}, status=403)
    items = queue(ChannelSettings.load(), 1)
    if not items:
        return JsonResponse({"message": "Черга порожня: нових об'єктів, статей і новин немає."}, status=409)
    post = publish_item(items[0], author=request.user)
    if post.status != "sent":
        return JsonResponse({"message": f"Не вийшло: {post.error}", "post": post_json(post)}, status=502)
    return JsonResponse({"post": post_json(post), **_state()})
