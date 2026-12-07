"""Look a person up in the public SFNU registers by a number typed in the admin.

Two public JSON files feed the tables on sfnu.ua: members (svidotstvo, «kod») and
qualification certificates of the State Property Fund («sertifikat»). Either number finds the
person. Only public fields are kept: no phones, e-mails or birth dates."""
from datetime import date

import requests
from django.core.cache import cache

BASE = "https://sfnu.ua/"
FILES = {"members": "arc_reestr_chlen1.json", "certs": "arc_reestr_fdmu.json"}
TTL = 6 * 60 * 60
HEADERS = {"User-Agent": "DOMINIUM-site/1.0 (+https://dominium.com.ua)"}


class RegistryError(Exception):
    pass


def _rows(name: str) -> list[dict]:
    key = f"sfnu:{name}"
    rows = cache.get(key)
    if rows is None:
        try:
            response = requests.get(BASE + FILES[name], headers=HEADERS, timeout=15)
            response.raise_for_status()
            rows = response.json()["rows"]
        except (requests.RequestException, ValueError, KeyError) as exc:
            raise RegistryError("Реєстр СФНУ зараз не відповідає. Спробуйте пізніше або заповніть вручну.") from exc
        cache.set(key, rows, TTL)
    return rows


def _val(value) -> str:
    value = (value or "").strip()
    return "" if value in ("-", "0") else value


def _date(value) -> date | None:
    try:
        return date.fromisoformat((value or "")[:10])
    except ValueError:
        return None


def short_name(fio: str) -> str:
    """«Кепіч Андрій Іванович» -> «Андрій Кепіч»."""
    parts = fio.split()
    return f"{parts[1]} {parts[0]}" if len(parts) >= 2 else fio.strip()


def lookup(number: str) -> dict | None:
    number = "".join(ch for ch in str(number) if ch.isdigit())
    if not number:
        return None
    members, certs = _rows("members"), _rows("certs")
    row = next((r for r in members if _val(r.get("kod")) == number), None)
    row = row or next((r for r in members if _val(r.get("sertifikat")) == number), None)
    row = row or next((r for r in certs if number in (_val(r.get("kod")), _val(r.get("sertifikat")))), None)
    if not row:
        return None
    fdmu_no = _val(row.get("sertifikat"))
    cert = next((r for r in certs if fdmu_no and _val(r.get("sertifikat")) == fdmu_no), None)
    return {
        "register_id": str(row.get("id", "")),
        "full_name": short_name(row.get("fio", "")),
        "register_name": " ".join((row.get("fio") or "").split()),
        "city": _val(row.get("gorod")),
        "company": _val(row.get("name_AN")),
        "position": _val(row.get("posada")),
        "sfnu_no": _val(row.get("kod")),
        "fdmu_no": fdmu_no,
        "fdmu_valid_to": (_date(cert.get("data_yes")) if cert else None),
    }
