"""Area with its real unit. Realtsoft keeps the area of land in sotkas (1 sotka = 100 m²), of everything else in m²."""

SOTKA_M2 = 100


def is_land(kind: str | None) -> bool:
    return (kind or "").startswith("Земля")


def area_text(value, kind: str | None) -> str:
    if not value:
        return ""
    if not is_land(kind):
        return f"{value:,} м²".replace(",", " ")
    if value >= 100:
        return f"{value / 100:,.2f}".rstrip("0").rstrip(".").replace(",", " ").replace(".", ",") + " га"
    return f"{value} сот."


def area_m2(value, kind: str | None):
    return value * SOTKA_M2 if value and is_land(kind) else value
