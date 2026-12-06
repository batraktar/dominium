"""«Обране» page of the «Карпати» design: the visitor's saved objects as search cards."""
from __future__ import annotations

from accounts.models import Favorite


def likes_context(request) -> dict:
    if not request.user.is_authenticated:
        return {"carpaty_likes": [], "carpaty_likes_hidden": 0}
    from dominium_backend.views.site_data import payloads

    order = list(Favorite.objects.filter(user=request.user).order_by("-added_at", "-id").values_list("property_id", flat=True))
    by_id = {row["id"]: row for row in payloads()["objects"]}
    rows = [by_id[i] for i in order if i in by_id]
    return {"carpaty_likes": rows, "carpaty_likes_hidden": len(order) - len(rows)}
