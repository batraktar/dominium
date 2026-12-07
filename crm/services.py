"""Create leads from site requests and serialize them for the admin."""
from house.models import JourneySession, Property

from dominium_backend.views.lead_source import source_label

from .models import Lead


def _normalize_phone(phone: str) -> str:
    digits = "".join(char for char in phone or "" if char.isdigit())
    return f"+{digits}" if digits else ""


def lead_from_site_form(cleaned: dict, manager_name: str = "") -> Lead:
    """Store a consultation request before it is sent to Telegram, so nothing is lost."""
    session = None
    session_id = cleaned.get("journey_session_id") or ""
    if session_id:
        session = JourneySession.objects.filter(session_id=session_id).first()
    prop = None
    if cleaned.get("property_id"):
        prop = Property.objects.filter(pk=cleaned["property_id"]).first()
    return Lead.objects.create(
        name=cleaned.get("name", "")[:150],
        phone=_normalize_phone(cleaned.get("phone", "")),
        email=(cleaned.get("email") or "").casefold(),
        message=cleaned.get("message", ""),
        channel="site_form",
        property=prop,
        property_url=(cleaned.get("property") or "")[:500],
        journey_session=session,
        source_label=source_label(session.utm_source, session.referrer_host) if session else "",
        utm_source=session.utm_source if session else "",
        utm_medium=session.utm_medium if session else "",
        utm_campaign=session.utm_campaign if session else "",
        crm_manager_name=manager_name[:150],
    )


def manager_name(user) -> str:
    if user is None:
        return ""
    return (getattr(user, "full_name", "") or user.get_username() or "").strip()


def lead_json(lead: Lead) -> dict:
    prop = lead.property
    return {
        "id": lead.id,
        "name": lead.name,
        "phone": lead.phone,
        "email": lead.email,
        "message": lead.message,
        "channel": lead.channel,
        "channel_label": lead.get_channel_display(),
        "status": lead.status,
        "source": lead.source_label or ("Сайт" if lead.channel == "site_form" else lead.get_channel_display()),
        "utm_campaign": lead.utm_campaign,
        "property": {"id": prop.id, "title": prop.title, "url": prop.get_absolute_url()} if prop else None,
        "property_url": lead.property_url,
        "manager_id": lead.manager_id,
        "manager": manager_name(lead.manager),
        "crm_manager_name": lead.crm_manager_name,
        "next_action_at": lead.next_action_at.isoformat() if lead.next_action_at else None,
        "next_action": lead.next_action,
        "lost_reason": lead.lost_reason,
        "created_at": lead.created_at.isoformat(),
        "notes": [
            {"id": n.id, "text": n.text, "author": manager_name(n.author), "created_at": n.created_at.isoformat()}
            for n in lead.notes.all()
        ],
    }
