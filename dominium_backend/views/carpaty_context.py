"""Server-rendered parts of the «Карпати» pages: what search engines and visitors without
JavaScript see — the object count, links to every settlement, the newest objects and a
price sentence computed from live data (never a fixed claim)."""
from __future__ import annotations

from django.urls import reverse

from dominium_backend.seo_regions import CITY_LANDING_CONFIG
from dominium_backend.views.hero_poster import poster_sources
from dominium_backend.views.site_data import payloads
from dominium_backend.certs import CERT, TEAM
from dominium_backend.offices import offices
from .trust_context import trust_context

MIN_PPM = 5  # a settlement needs this many priced houses and flats to be compared


def landing_urls() -> dict[str, str]:
    return {cfg.get("city") or cfg["name"]: reverse("city_landing", kwargs={"city_slug": slug})
            for slug, cfg in CITY_LANDING_CONFIG.items() if cfg.get("region_slug") == "zakarpattia"}


def city_url(name: str, landings: dict[str, str] | None = None) -> str:
    landings = landing_urls() if landings is None else landings
    if name in landings:
        return landings[name]
    from urllib.parse import urlencode
    return f"{reverse('property_search')}?{urlencode({'city': name})}"


def price_sentence(cities: list[dict]) -> str:
    rated = [c for c in cities if c.get("ppm") and c.get("ppm_n", 0) >= MIN_PPM]
    if len(rated) < 2:
        return "Медіана будинків і квартир у продажі на нашому сайті."
    hi = max(rated, key=lambda c: c["ppm"])
    lo = min(rated, key=lambda c: c["ppm"])
    ratio = hi["ppm"] / lo["ppm"]
    times = f"у {ratio:.1f} раза".replace(".", ",")
    return (f"Медіана будинків і квартир у продажі на нашому сайті. Найдорожчий метр — {hi['name']} "
            f"({hi['ppm']} $), найдешевший — {lo['name']} ({lo['ppm']} $): різниця {times}.")


def objects_word(n: int) -> str:
    if n % 10 == 1 and n % 100 != 11:
        return "об'єкт"
    if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14:
        return "об'єкти"
    return "об'єктів"


def home_context() -> dict:
    data = payloads()
    market = data["market"]
    landings = landing_urls()
    cities = [dict(c, url=city_url(c["name"], landings)) for c in market["cities"]]
    return {
        "carpaty_total": market["total"],
        "carpaty_total_word": objects_word(market["total"]),
        "carpaty_cities": cities,
        "carpaty_price_sentence": price_sentence(market["cities"]),
        "carpaty_listings": data["listings"],
        "carpaty_landings": landings,
        "carpaty_poster": poster_sources(),
        **trust_context(),
        "offices": offices(),
        "cert": CERT,
        "sfnu_team": TEAM,
        "map_offices": [{"city": o["city"], "street": o["street"], "room": o["room"], "lat": o["lat"], "lng": o["lng"], "routes": o["routes"]} for o in offices() if o["lat"] is not None],
    }
