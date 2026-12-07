"""When the factory posts: the slots of the day (Kyiv time), weekdays and the daily cap.

A slot is due from its time plus a random minute (random_minutes) for WINDOW; it is used once a post was tried in it (sent or
failed), so a broken channel never floods retries. Slots missed while the server was off
are skipped, not posted late at night."""
import hashlib
import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

from .models import ChannelPost, ChannelSettings

KYIV = ZoneInfo("Europe/Kyiv")
WINDOW = timedelta(minutes=90)


def parse_times(raw: str) -> list[str]:
    out = set()
    for part in re.split(r"[,\s;]+", raw or ""):
        m = re.fullmatch(r"(\d{1,2})[:.](\d{2})", part.strip())
        if m and int(m.group(1)) < 24 and int(m.group(2)) < 60:
            out.add(f"{int(m.group(1)):02d}:{m.group(2)}")
    return sorted(out)


def offset(cfg: ChannelSettings, local: datetime, slot: str) -> int:
    """Random minute of the slot, the same all day (so the 10-minute timer agrees with itself)."""
    spread = max(0, min(cfg.random_minutes or 0, 59))
    if not spread:
        return 0
    seed = hashlib.sha1(f"{local:%Y-%m-%d} {slot}".encode()).hexdigest()
    return int(seed, 16) % (spread + 1)


def _day_start(local: datetime) -> datetime:
    return local.replace(hour=0, minute=0, second=0, microsecond=0)


def today_auto(local: datetime):
    return ChannelPost.objects.filter(auto=True, created_at__gte=_day_start(local))


def day_plan(cfg: ChannelSettings, now: datetime | None = None) -> list[dict]:
    """Every slot of today with its state: done, failed, missed, due or later."""
    local = (now or timezone.now()).astimezone(KYIV)
    used = {p.slot: p for p in today_auto(local).exclude(slot="")}
    works_today = str(local.isoweekday()) in cfg.weekdays
    plan = []
    for slot in parse_times(cfg.times):
        h, m = map(int, slot.split(":"))
        at = local.replace(hour=h, minute=m, second=0, microsecond=0) + timedelta(minutes=offset(cfg, local, slot))
        if not works_today:
            state = "off"
        elif slot in used:
            state = "done" if used[slot].status == "sent" else "failed"
        elif at > local:
            state = "later"
        elif local - at <= WINDOW:
            state = "due"
        else:
            state = "missed"
        plan.append({"slot": slot, "at": f"{at:%H:%M}", "state": state,
                     "post_id": used[slot].id if slot in used else None})
    return plan


def due_slot(cfg: ChannelSettings, now: datetime | None = None) -> str | None:
    local = (now or timezone.now()).astimezone(KYIV)
    if today_auto(local).filter(status="sent").count() >= cfg.max_per_day:
        return None
    due = [p["slot"] for p in day_plan(cfg, now) if p["state"] == "due"]
    return due[-1] if due else None
