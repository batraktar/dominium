"""Agency offices: one list for the homepage, the map, structured data and contact blocks.

Coordinates only where the building is confirmed (OpenStreetMap, 2026-12-07); without them
the office still gets route buttons, built from the address, but no pin on the map."""
from urllib.parse import quote_plus

OFFICES = (
    {"city": "Хуст", "street": "вул. Корятовича, 10", "room": "1 і 3 поверх, кабінет 1",
     "query": "вулиця Корятовича 10, Хуст", "lat": 48.176197, "lng": 23.294535},
    {"city": "Виноградів", "street": "вул. Миру, 27", "room": "2 поверх, кабінет 2",
     "query": "вулиця Миру 27, Виноградів", "lat": None, "lng": None},
    {"city": "Ужгород", "street": "вул. Підградська, 1А", "room": "БЦ IDM, 5 поверх, кабінет 509",
     "query": "вулиця Підградська 1А, Ужгород", "lat": None, "lng": None},
)


def routes(o: dict) -> dict:
    """Driving directions in Google Maps, Waze and Apple Maps: to the pin if known, else to the address."""
    full = f"{o['query']}, Закарпатська область, Україна"
    if o["lat"] is not None:
        ll = f"{o['lat']},{o['lng']}"
        return {"google": f"https://www.google.com/maps/dir/?api=1&destination={ll}&travelmode=driving",
                "waze": f"https://waze.com/ul?ll={ll}&navigate=yes",
                "apple": f"https://maps.apple.com/?daddr={ll}&q={quote_plus('DOMINIUM, ' + o['city'])}&dirflg=d"}
    q = quote_plus(full)
    return {"google": f"https://www.google.com/maps/dir/?api=1&destination={q}&travelmode=driving",
            "waze": f"https://waze.com/ul?q={q}&navigate=yes",
            "apple": f"https://maps.apple.com/?daddr={q}&dirflg=d"}


def offices() -> list[dict]:
    return [dict(o, routes=routes(o)) for o in OFFICES]
