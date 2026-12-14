"""Object matching in the client bot: deal → type → place → rooms → budget, then up to five
cards with a photo, the price and «Хочу показ». Every step edits the same message, so the chat
stays short. The answers live in BotChat.pick and later feed the subscription to new objects."""
from django.utils import timezone

from dominium_backend.views.site_data import payloads
from house.services.area import area_text

from . import client_api
from .compose import plain, site_url
from .models import BotChat

PAGE = 5
TYPES = {"h": ("🏡 Будинок", {"Будинок"}), "f": ("🏢 Квартира", {"Квартира", "Кімната"}),
         "l": ("🌱 Земля", {"Земля під інд. будівництво", "Земля сільгосппризначення"}),
         "c": ("🏬 Комерція", None), "a": ("Будь-який", None)}
LIVING = {"Будинок", "Квартира", "Кімната"}
ROOMS = {"1": "1", "2": "2", "3": "3", "4": "4+", "a": "Будь-яка"}
BUDGET = {"s": [(0, 30000, "до 30 000 $"), (30000, 60000, "30-60 тис. $"), (60000, 100000, "60-100 тис. $"),
                (100000, 200000, "100-200 тис. $"), (200000, None, "від 200 тис. $")],
          "r": [(0, 300, "до 300 $/міс"), (300, 500, "300-500 $/міс"), (500, 1000, "500-1000 $/міс"),
                (1000, None, "від 1000 $/міс")]}
ANY = "Будь-який"
START = {"inline_keyboard": [[{"text": "🔎 Підібрати об'єкт", "callback_data": "pk:go"}],
                             [{"text": "🗺 Карта і пошук", "web_app": {
                                 "url": site_url("/search/?utm_source=telegram&utm_medium=miniapp&utm_campaign=start")}}]]}


def _kb(rows) -> dict:
    return {"inline_keyboard": rows}


def _btn(text, data) -> dict:
    return {"text": text, "callback_data": data}


def _type_ok(row, key) -> bool:
    names = TYPES.get(key, (None, None))[1]
    if key == "c":
        return bool(row["k"]) and row["k"] not in LIVING and "Земля" not in row["k"]
    return key in ("a", None) or row["k"] in (names or set())


def matches(rows: list[dict], pick: dict) -> list[dict]:
    deal = {"s": "Продаж", "r": "Оренда"}.get(pick.get("d"))
    out = [r for r in rows if (not deal or r["d"] == deal) and _type_ok(r, pick.get("k"))]
    if pick.get("c"):
        out = [r for r in out if r["city"] == pick["c"]]
    rm = pick.get("rm")
    if rm and rm != "a":
        out = [r for r in out if r["rm"] and (r["rm"] >= 4 if rm == "4" else r["rm"] == int(rm))]
    lo, hi = pick.get("lo"), pick.get("hi")
    if lo is not None:
        out = [r for r in out if r["p"] and r["p"] >= lo and (hi is None or r["p"] < hi)]
    return out


def summary(pick: dict) -> str:
    parts = [{"s": "Купівля", "r": "Оренда"}.get(pick.get("d"), "")]
    if pick.get("k") not in (None, "a"):
        parts.append(TYPES[pick["k"]][0].split(" ", 1)[1])
    parts.append(pick.get("c") or "усе Закарпаття")
    if pick.get("rm") not in (None, "a"):
        parts.append(f"{ROOMS[pick['rm']]} кімн.")
    if pick.get("lo") is not None:
        parts.append(next(t for lo, hi, t in BUDGET[pick["d"]] if lo == pick["lo"]))
    return " · ".join(p for p in parts if p)


def _step(chat: BotChat, message_id: int, text: str, rows: list) -> None:
    data = {"chat_id": chat.chat_id, "text": plain(text), "reply_markup": _kb(rows)}
    if message_id and client_api.try_call("editMessageText", {**data, "message_id": message_id}):
        return
    client_api.try_call("sendMessage", data)


def ask_deal(chat, mid):
    _step(chat, mid, "Що шукаєте?", [[_btn("🔑 Купити", "pk:d:s"), _btn("📅 Орендувати", "pk:d:r")]])


def ask_type(chat, mid):
    rows = [[_btn(TYPES[k][0], f"pk:k:{k}") for k in ("h", "f")], [_btn(TYPES[k][0], f"pk:k:{k}") for k in ("l", "c")],
            [_btn(ANY, "pk:k:a")]]
    _step(chat, mid, f"{summary(chat.pick)}\n\nЯкий тип?", rows)


def ask_city(chat, mid, rows_all):
    counts = {}
    for r in matches(rows_all, {"d": chat.pick.get("d"), "k": chat.pick.get("k")}):
        if r["city"]:
            counts[r["city"]] = counts.get(r["city"], 0) + 1
    top = sorted(counts.items(), key=lambda x: (-x[1], x[0]))[:8]
    chat.pick["cities"] = [name for name, _n in top]
    buttons = [_btn(f"{name} · {n}", f"pk:c:{i}") for i, (name, n) in enumerate(top)]
    rows = [buttons[i:i + 2] for i in range(0, len(buttons), 2)] + [[_btn("Усе Закарпаття", "pk:c:a")]]
    _step(chat, mid, f"{summary(chat.pick)}\n\nДе саме? Поруч кількість об'єктів зараз.", rows)


def ask_rooms(chat, mid):
    rows = [[_btn(t, f"pk:rm:{k}") for k, t in list(ROOMS.items())[:4]], [_btn(ROOMS["a"], "pk:rm:a")]]
    _step(chat, mid, f"{summary(chat.pick)}\n\nСкільки кімнат?", rows)


def ask_budget(chat, mid):
    ranges = BUDGET[chat.pick.get("d") or "s"]
    rows = [[_btn(t, f"pk:b:{i}")] for i, (_lo, _hi, t) in enumerate(ranges)] + [[_btn("Будь-який бюджет", "pk:b:a")]]
    _step(chat, mid, f"{summary(chat.pick)}\n\nЯкий бюджет?", rows)


def _card(row) -> tuple[str, dict]:
    price = f"{int(row['p']):,} $".replace(",", " ") + (" / міс" if row["d"] == "Оренда" else "") if row["p"] else "Ціна за запитом"
    facts = " · ".join(x for x in (row["k"], area_text(row["m"], row["k"]), f"{row['rm']} кімн." if row["rm"] and row["k"] in LIVING else "") if x)
    text = plain(f"{row['t']}\n💰 {price}\n📍 {row['a']}\n{facts}")
    url = site_url(f"{row['u']}?utm_source=telegram&utm_medium=bot&utm_campaign=pick")
    return text, _kb([[{"text": "Детальніше", "url": url}, _btn("🙋 Хочу показ", f"pk:w:{row['id']}")]])


def show(chat: BotChat, mid: int, rows_all: list, page: int = 0) -> None:
    found = matches(rows_all, chat.pick)
    head = f"{summary(chat.pick)}\n\n"
    if not found:
        _step(chat, mid, head + "Зараз таких об'єктів немає. Можна змінити запит або підписатися: "
                                "напишемо, щойно з'явиться підходящий.", _after(chat, more=False))
        return
    part = found[page * PAGE:(page + 1) * PAGE]
    _step(chat, mid, head + f"Знайшли {len(found)}. Ось {page * PAGE + 1}-{page * PAGE + len(part)}:", [])
    for row in part:
        text, markup = _card(row)
        photo = site_url(row["img"]) if row["img"] else ""
        sent = photo and client_api.try_call("sendPhoto", {"chat_id": chat.chat_id, "photo": photo,
                                                          "caption": text, "reply_markup": markup})
        if not sent:
            client_api.try_call("sendMessage", {"chat_id": chat.chat_id, "text": text, "reply_markup": markup})
    more = len(found) > (page + 1) * PAGE
    client_api.try_call("sendMessage", {"chat_id": chat.chat_id, "text": "Що далі?",
                                        "reply_markup": _kb(_after(chat, more=more, page=page))})


def _after(chat, more: bool, page: int = 0) -> list:
    rows = [[_btn("Показати ще", f"pk:m:{page + 1}")]] if more else []
    return rows + [[_btn("🔔 Повідомляти про нові", "pk:sub")], [_btn("🔄 Новий підбір", "pk:go")]]


def on_callback(chat: BotChat, data: str, mid: int) -> str | None:
    """Handle «pk:…» buttons; returns the short notice for answerCallbackQuery."""
    _, key, *rest = data.split(":")
    arg = rest[0] if rest else ""
    rows = payloads()["objects"]
    pick = dict(chat.pick or {})
    if key == "go":
        chat.pick = {"subscribed": pick.get("subscribed", False)}
        ask_deal(chat, mid)
    elif key == "d" and arg in ("s", "r"):
        chat.pick = {**pick, "d": arg}
        ask_type(chat, mid)
    elif key == "k" and arg in TYPES:
        chat.pick = {**pick, "k": arg}
        ask_city(chat, mid, rows)
    elif key == "c":
        names = pick.get("cities") or []
        city = names[int(arg)] if arg.isdigit() and int(arg) < len(names) else ""
        chat.pick = {**pick, "c": city}
        (ask_rooms if pick.get("k") in ("h", "f") else ask_budget)(chat, mid)
    elif key == "rm" and arg in ROOMS:
        chat.pick = {**pick, "rm": arg}
        ask_budget(chat, mid)
    elif key == "b":
        ranges = BUDGET[pick.get("d") or "s"]
        lo, hi = (ranges[int(arg)][:2] if arg.isdigit() and int(arg) < len(ranges) else (None, None))
        chat.pick = {**pick, "lo": lo, "hi": hi, "at": timezone.now().isoformat()}
        show(chat, mid, rows)
    elif key == "m" and arg.isdigit():
        show(chat, 0, rows, int(arg))
    else:
        return None
    chat.save(update_fields=["pick", "updated_at"])
    return ""
