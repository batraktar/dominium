"""Cache-busting for the «Карпати» design's own CSS and JS modules.

nginx serves /static/ with a 30-day cache and the file names carry no hash, so after a
release a returning visitor would keep the old CSS/JS next to the new HTML. Every link gets
``?v=<hash of the files' contents>``; ES modules imported by relative path are versioned
through an import map, since a query on the entry script does not reach its imports.
"""
import hashlib
import json
from functools import lru_cache
from pathlib import Path

from django import template
from django.conf import settings
from django.templatetags.static import static
from django.utils.safestring import mark_safe

register = template.Library()

ROOT = "carpaty"
KINDS = ("js", "css")


def _source_dir() -> Path:
    return Path(settings.BASE_DIR) / "static" / ROOT


@lru_cache(maxsize=1)
def asset_version() -> str:
    digest = hashlib.sha1()
    base = _source_dir()
    for kind in KINDS:
        for path in sorted((base / kind).rglob("*")):
            if path.is_file():
                digest.update(str(path.relative_to(base)).encode())
                digest.update(path.read_bytes())
    return digest.hexdigest()[:10]


@lru_cache(maxsize=1)
def _module_paths() -> tuple:
    base = _source_dir() / "js"
    return tuple(f"{ROOT}/js/{p.relative_to(base).as_posix()}" for p in sorted(base.rglob("*.js")))


@register.simple_tag
def vstatic(path: str) -> str:
    return f"{static(path)}?v={asset_version()}"


@register.simple_tag(takes_context=True)
def carpaty_importmap(context) -> str:
    version = asset_version()
    imports = {static(p): f"{static(p)}?v={version}" for p in _module_paths()}
    body = json.dumps({"imports": imports}, ensure_ascii=False).replace("<", "\\u003c")
    request = context.get("request")
    nonce = getattr(request, "csp_nonce", "") if request is not None else ""
    return mark_safe(f'<script nonce="{nonce}" type="importmap">{body}</script>')
