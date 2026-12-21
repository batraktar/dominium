"""Small copies of the card photos for the «Карпати» pages.

A search card is about 220–330 px wide, but its photo was the full 1280 px original
(80–120 KB each, two dozen per page). ``make_thumb`` writes a 560 px WebP copy under
``MEDIA_ROOT/thumbs/w560/`` with the same relative path, and ``card_url`` hands the copy
to the page only when it exists and is not older than the original, so a missing or
stale copy never breaks a card: the page simply gets the original as before.

Copies are made by ``manage.py make_card_thumbs`` (run after deploy and by cron).
"""
from __future__ import annotations

from pathlib import Path

from django.conf import settings

WIDTH = 560
QUALITY = 74
FOLDER = f"thumbs/w{WIDTH}"


def _media_root() -> Path:
    return Path(settings.MEDIA_ROOT)


def thumb_path(name: str) -> Path:
    """Where the copy of the stored file ``name`` (relative to MEDIA_ROOT) lives."""
    rel = Path(name)
    return _media_root() / FOLDER / rel.with_suffix(".webp")


def _fresh(original: Path, thumb: Path) -> bool:
    try:
        return thumb.stat().st_mtime >= original.stat().st_mtime
    except OSError:
        return False


def card_url(image_field) -> str:
    """URL of the small copy when it is ready, otherwise of the original photo."""
    if not image_field:
        return ""
    name = image_field.name
    original = _media_root() / name
    thumb = thumb_path(name)
    if _fresh(original, thumb):
        return f"{settings.MEDIA_URL}{FOLDER}/{Path(name).with_suffix('.webp').as_posix()}"
    return image_field.url


def make_thumb(name: str, *, force: bool = False) -> bool:
    """Write the small copy of ``name``; True when a file was written."""
    from PIL import Image, ImageOps

    original = _media_root() / name
    thumb = thumb_path(name)
    if not original.is_file() or (not force and _fresh(original, thumb)):
        return False
    with Image.open(original) as img:
        img = ImageOps.exif_transpose(img)
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGB")
        if img.width > WIDTH:
            img = img.resize((WIDTH, round(img.height * WIDTH / img.width)), Image.LANCZOS)
        thumb.parent.mkdir(parents=True, exist_ok=True)
        tmp = thumb.with_suffix(".tmp")
        img.save(tmp, "WEBP", quality=QUALITY, method=5)  # Pillow writes no EXIF unless asked
    tmp.replace(thumb)
    return True
