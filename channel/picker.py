"""What the factory posts next: new objects and new articles that never went out,
taking turns, oldest first; every N-th article goes as a Telegraph page (telegraph_share %)."""
from datetime import timedelta

from django.utils import timezone

from house.models import Article
from house.services.crm_import_policy import public_properties_queryset

from .models import ChannelPost, ChannelSettings


def _objects(cfg, limit):
    if not cfg.post_objects:
        return []
    since = timezone.now() - timedelta(days=cfg.object_days)
    qs = (public_properties_queryset().filter(created_at__gte=since)
          .exclude(channel_posts__status="sent").select_related("property_type", "deal_type")
          .prefetch_related("images").order_by("created_at", "id").distinct())
    return list(qs[:limit])


def _articles(cfg, limit):
    if not cfg.post_articles:
        return []
    since = timezone.now() - timedelta(days=cfg.article_days)
    qs = (Article.objects.filter(is_published=True, published_at__gte=since)
          .exclude(channel_posts__status="sent").order_by("published_at", "id").distinct())
    return list(qs[:limit])


def telegraph_turns(cfg: ChannelSettings, count: int) -> list[bool]:
    """For the next `count` articles: which of them go as Telegraph pages (spread evenly by the share)."""
    done = ChannelPost.objects.filter(kind="article", status="sent").count()
    share = max(0, min(cfg.telegraph_share, 100))
    return [((done + i + 1) * share) // 100 > ((done + i) * share) // 100 for i in range(count)]


def queue(cfg: ChannelSettings, size: int = 6) -> list[dict]:
    objects, articles = _objects(cfg, size), _articles(cfg, size)
    turns = iter(telegraph_turns(cfg, len(articles)))
    last = ChannelPost.objects.filter(auto=True, status="sent").values_list("kind", flat=True).first()
    order = ["article", "object"] if last == "object" else ["object", "article"]
    pools = {"object": objects, "article": articles}
    out = []
    while len(out) < size and (pools["object"] or pools["article"]):
        for kind in order:
            if pools[kind] and len(out) < size:
                item = pools[kind].pop(0)
                out.append({"kind": kind, "item": item, "telegraph": next(turns) if kind == "article" else False})
    return out
