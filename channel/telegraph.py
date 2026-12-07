"""Telegraph (telegra.ph) pages for articles: free, no key; the account is created once
and its token kept in ChannelSettings. In Telegram such a page opens instantly (Instant View)."""
import re

import requests

from .compose import PHONE, plain, site_url
from .models import ChannelSettings
from .telegram_api import ChannelError

API = "https://api.telegra.ph"


def _http(url: str, payload: dict):
    return requests.post(url, json=payload, timeout=30)


def _call(method: str, payload: dict) -> dict:
    try:
        body = _http(f"{API}/{method}", payload).json()
    except (requests.RequestException, ValueError) as exc:
        raise ChannelError(f"Telegraph недоступний: {exc.__class__.__name__}") from exc
    if not body.get("ok"):
        raise ChannelError(f"Telegraph: {body.get('error') or 'помилка'}"[:280])
    return body["result"]


def _token(cfg: ChannelSettings) -> str:
    if not cfg.telegraph_token:
        result = _call("createAccount", {"short_name": "DOMINIUM", "author_name": cfg.telegraph_author[:128],
                                         "author_url": site_url("/")})
        cfg.telegraph_token = result["access_token"]
        cfg.save(update_fields=["telegraph_token"])
    return cfg.telegraph_token


def _is_heading(block: str) -> bool:
    return "\n" not in block and len(block) <= 90 and not re.search(r"[.!?:;,]$", block)


def _abs(url: str) -> str:
    return url if url.startswith("http") else site_url(url)


def article_nodes(article, link: str) -> list:
    """The article as Telegraph nodes: cover, paragraphs and headings, its photos, then the link and phone."""
    blocks = [b.strip() for b in re.split(r"\n\s*\n", article.body or "") if b.strip()]
    images = [i for i in article.images.all() if i.image]
    nodes = []
    if article.cover_image:
        nodes.append({"tag": "figure", "children": [{"tag": "img", "attrs": {"src": _abs(article.cover_image.url)}}]})
    step = max(len(blocks) // (len(images) + 1), 1) if images else 0
    for n, block in enumerate(blocks, 1):
        tag = "h3" if _is_heading(block) else "p"
        nodes.append({"tag": tag, "children": [plain(block.replace("\n", " "))]})
        if images and step and n % step == 0:
            img = images.pop(0)
            fig = [{"tag": "img", "attrs": {"src": _abs(img.image.url)}}]
            if img.caption:
                fig.append({"tag": "figcaption", "children": [plain(img.caption)]})
            nodes.append({"tag": "figure", "children": fig})
    nodes.append({"tag": "p", "children": [
        "Об'єкти й ціни: ", {"tag": "a", "attrs": {"href": link}, "children": ["dominium.com.ua"]},
        f" · {PHONE}"]})
    return nodes


def create_page(article, link: str) -> str:
    cfg = ChannelSettings.load()
    result = _call("createPage", {
        "access_token": _token(cfg), "title": plain(article.title)[:256], "author_name": cfg.telegraph_author[:128],
        "author_url": site_url("/"), "content": article_nodes(article, link), "return_content": False,
    })
    return result["url"]
