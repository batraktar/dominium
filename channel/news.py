"""Real-estate news for the channel: headlines from RSS sources (Google News searches and
news sites), filtered to the housing market, stored once, posted as a title with a link.

Only the headline, a short teaser and the link go to the channel: the article stays at its source."""
import html
import logging
import re
import xml.etree.ElementTree as ET
from datetime import timedelta
from email.utils import parsedate_to_datetime

import requests
from django.db import IntegrityError
from django.utils import timezone

from .models import ChannelSettings, NewsItem

logger = logging.getLogger(__name__)

FETCH_EVERY = timedelta(hours=1)
UA = {"User-Agent": "DOMINIUM-channel/1.0 (+https://dominium.com.ua)"}
MARKET = re.compile(
    r"нерухом|ринок житла|ринку житла|ціни на житло|цін[иа] на квартир|вартість (житла|квартир|оренди|будинк|метра)"
    r"|оренд[аиуі]\w* (житла|квартир|будинк)|квартир\w* (подорож|дорож|здешев)|іпотек|єОсел|новобуд|девелопер"
    r"|забудовник|квадратн\w+ метр|купівл\w* (житла|квартир|будинк)|земельн\w+ ділян|житлов\w+ ваучер|ЖК ",
    re.I)
NOT_MARKET = re.compile(
    r"удар|атак|обстріл|ракет|дрон|шахед|окупант|фронт|загибл|поранен|пожеж|вибух|зруйнов|пошкодж|понівеч"
    r"|рятувальн|поліці|суд над|вбив|роман |серіал|фільм", re.I)
BAD_SOURCES = re.compile(r"vietnam|baomoi|\.ru\b|ria\.ru|lenta", re.I)  # machine-translated or Russian outlets
LOCAL = re.compile(r"Закарпат|Ужгород|Мукачев|Хуст|Берегов|Виноградів|Свалява|Рахів|Тячів|Іршав", re.I)


SAME_STORY = 0.33  # share of common word stems: six outlets retelling one story count as one


def stems(title: str) -> set[str]:
    return {w[:4] for w in re.findall(r"[\w’']{4,}", title.lower())}


def same_story(a: set[str], b: set[str]) -> bool:
    return bool(a and b) and len(a & b) / len(a | b) >= SAME_STORY


def _text(node, tag):
    found = node.find(tag)
    return (found.text or "").strip() if found is not None and found.text else ""


def _clean(raw: str) -> str:
    text = html.unescape(re.sub(r"<[^>]+>", " ", raw or ""))
    return re.sub(r"\s+", " ", text).strip()


def _teaser(raw: str, title: str) -> str:
    text = _clean(raw)
    if not text or text[:40].lower() in title.lower() or len(text) < 40:
        return ""  # Google News repeats the title there
    cut = re.match(r"(.{40,260}?[.!?])(\s|$)", text)
    return cut.group(1) if cut else ""


def parse(xml_text: str, fallback_source: str = "") -> list[dict]:
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return []
    items = []
    for it in root.iter("item"):
        title, link = _clean(_text(it, "title")), _text(it, "link")
        if not title or not link.startswith("http"):
            continue
        source = _clean(_text(it, "source"))
        if source and title.endswith(f" - {source}"):
            title = title[: -len(source) - 3].strip()
        try:
            published = parsedate_to_datetime(_text(it, "pubDate"))
        except (TypeError, ValueError):
            continue
        enclosure = it.find("enclosure")
        image = enclosure.get("url", "") if enclosure is not None and "image" in enclosure.get("type", "") else ""
        items.append({"title": title[:300], "url": link[:700], "source": (source or fallback_source)[:120],
                      "summary": _teaser(_text(it, "description"), title), "image_url": image[:700],
                      "published_at": published})
    return items


def relevant(entry: dict) -> bool:
    if BAD_SOURCES.search(entry["source"] or "") or BAD_SOURCES.search(entry["url"].split("/")[2] if "//" in entry["url"] else ""):
        return False
    text = f"{entry['title']} {entry['summary']}"
    return bool(MARKET.search(text)) and not NOT_MARKET.search(text)


def _source_name(url: str) -> str:
    host = re.sub(r"^https?://(www\.)?", "", url).split("/")[0]
    return {"rbc.ua": "РБК-Україна"}.get(host, host)


def fetch(cfg: ChannelSettings, force: bool = False) -> int:
    """Read every source once an hour; store new relevant headlines. Returns how many were added."""
    now = timezone.now()
    if not force and cfg.news_fetched_at and now - cfg.news_fetched_at < FETCH_EVERY:
        return 0
    since = now - timedelta(days=cfg.news_days)
    seen = [stems(t) for t in NewsItem.objects.filter(published_at__gte=since).values_list("title", flat=True)]
    added = 0
    for url in [u.strip() for u in (cfg.news_sources or "").splitlines() if u.strip().startswith("http")]:
        try:
            response = requests.get(url, headers=UA, timeout=20)
            response.raise_for_status()
        except requests.RequestException as exc:
            logger.warning("Новини: джерело %s недоступне (%s)", url[:80], exc.__class__.__name__)
            continue
        for entry in parse(response.text, _source_name(url)):
            key = stems(entry["title"])
            if entry["published_at"] < since or not relevant(entry) or any(same_story(key, k) for k in seen):
                continue
            try:
                NewsItem.objects.create(local=bool(LOCAL.search(entry["title"] + entry["summary"])), **entry)
            except IntegrityError:
                continue
            seen.append(key)
            added += 1
    cfg.news_fetched_at = now
    cfg.save(update_fields=["news_fetched_at"])
    return added
