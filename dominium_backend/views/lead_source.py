"""Where a lead came from, as one line for the manager's Telegram message.

The visit's first touch (UTM tags or the referring site) is stored on JourneySession by the
journey analytics; this turns it into words such as «DOM.RIA · оголошення · zakarpattia».
"""
from house.models import JourneySession

# Known sources by utm_source value or referring host, in the words managers use.
SOURCE_NAMES = {
    "domria": "DOM.RIA", "dom.ria.com": "DOM.RIA",
    "olx": "OLX", "olx.ua": "OLX", "www.olx.ua": "OLX", "m.olx.ua": "OLX",
    "lun": "ЛУН", "lun.ua": "ЛУН",
    "google_business": "Google Карти (профіль компанії)",
    "telegram": "Telegram", "t.me": "Telegram", "web.telegram.org": "Telegram",
    "instagram": "Instagram", "instagram.com": "Instagram", "l.instagram.com": "Instagram",
    "facebook": "Facebook", "facebook.com": "Facebook", "l.facebook.com": "Facebook", "m.facebook.com": "Facebook",
    "tiktok": "TikTok", "tiktok.com": "TikTok",
    "google": "Google пошук", "www.google.com": "Google пошук", "www.google.com.ua": "Google пошук",
}


def source_label(utm_source: str, referrer_host: str) -> str:
    key = (utm_source or referrer_host or "").strip().lower()
    if not key:
        return "прямий захід (посилання набрали або зберегли)"
    return SOURCE_NAMES.get(key, key)


def journey_source_line(journey_session_id: str) -> str:
    """Markdown line «📍 Джерело: …» or "" when the visit is unknown."""
    if not journey_session_id:
        return ""
    session = JourneySession.objects.filter(session_id=journey_session_id).first()
    if session is None:
        return ""
    parts = [source_label(session.utm_source, session.referrer_host)]
    parts += [value for value in (session.utm_medium, session.utm_campaign) if value]
    label = " · ".join(parts).replace("*", "").replace("_", " ")
    return f"\n📍 *Джерело:* {label}"


def source_breakdown(sessions, events, limit=10):
    """Visits per source for the admin report, merged by the human label.

    Rows keep utm_source / utm_medium for the old React table and add ``label``, ``contacts``
    (visits with a phone or messenger click) so a source can be judged by calls, not clicks.
    """
    from collections import Counter
    from django.db.models import Count

    contact_sessions = set(events.filter(event_type="contact_click").values_list("session_id", flat=True))
    rows, contacts = Counter(), Counter()
    meta = {}
    for row in sessions.values("id", "utm_source", "utm_medium", "referrer_host"):
        label = source_label(row["utm_source"], row["referrer_host"])
        key = (label, row["utm_medium"] or "")
        rows[key] += 1
        contacts[key] += row["id"] in contact_sessions
        meta.setdefault(key, row["utm_source"] or row["referrer_host"] or "direct")
    out = [{"label": label, "utm_source": meta[(label, medium)], "utm_medium": medium,
            "sessions": count, "contacts": contacts[(label, medium)]}
           for (label, medium), count in rows.most_common(limit)]
    channels = list(events.filter(event_type="contact_click").values("metadata__channel")
                    .annotate(clicks=Count("id")).order_by("-clicks"))
    return out, [{"channel": c["metadata__channel"] or "other", "clicks": c["clicks"]} for c in channels]
