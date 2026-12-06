"""Which still picture of the hero relief the home page shows while the 3D model loads.

The live model picks its look in the browser (static/carpaty/js/relief/sun.js): «Ніч» when
the sun is below -3° in Uzhhorod or the device uses a dark theme, «Топо» otherwise. The
server repeats the sun part, and the dark-theme part is a ``prefers-color-scheme`` media
query in the <picture>, so the still and the live model start in the same look.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone

LAT, LNG = 48.62, 22.3
# layout of the hero: phones (mobile camera), tablets (stacked layout, desktop camera), wide screens
LAYOUTS = (("phone", "(max-width: 699px)"), ("tablet", "(max-width: 860px)"), ("wide", ""))


def sun_altitude(now: datetime | None = None) -> float:
    """Sun altitude in degrees over Uzhhorod; the same simplified NOAA formula as sun.js."""
    d = now or datetime.now(timezone.utc)
    day = (d - datetime(d.year, 1, 1, tzinfo=timezone.utc)).total_seconds() / 86400 + 1
    g = (2 * math.pi / 365) * (day - 1 + (d.hour - 12) / 24)
    decl = (0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g) - 0.006758 * math.cos(2 * g)
            + 0.000907 * math.sin(2 * g) - 0.002697 * math.cos(3 * g) + 0.00148 * math.sin(3 * g))
    eqt = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g)
                    - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    minutes = d.hour * 60 + d.minute + d.second / 60
    ha = math.radians((minutes + eqt + 4 * LNG) / 4 - 180)
    lat = math.radians(LAT)
    cos = math.sin(lat) * math.sin(decl) + math.cos(lat) * math.cos(decl) * math.cos(ha)
    return math.degrees(math.asin(max(-1.0, min(1.0, cos))))


def poster_sources(now: datetime | None = None) -> dict:
    """<source> rows (most specific first) and the fallback image for the hero still."""
    night = sun_altitude(now) < -3
    rows = []
    for layout, media in LAYOUTS:
        looks = [("night", "(prefers-color-scheme: dark)"), ("topo", "")] if not night else [("night", "")]
        for look, scheme in looks:
            query = " and ".join(q for q in (scheme, media) if q)
            for fmt in ("avif", "webp"):
                rows.append({"media": query, "type": f"image/{fmt}", "src": f"carpaty/img/hero/{look}-{layout}.{fmt}"})
    look = "night" if night else "topo"
    return {"rows": rows, "fallback": f"carpaty/img/hero/{look}-wide.webp", "look": look}
