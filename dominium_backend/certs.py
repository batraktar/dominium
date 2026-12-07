"""Certification shown on the site. Checked in the SFNU register on 2026-12-07:
https://sfnu.ua/?rieltor=3082 (company DOMINIUM, director). A qualification certificate is issued
to a person, not to an agency, so the site names whose it is."""

CERT = {
    "holder": "Андрій Кепіч",
    "role": "директор агенції",
    "fdmu_no": "2737",
    "valid_from": "12.09.2025",
    "valid_to": "12.09.2028",
    "sfnu_no": "2838",
    "branch": "голова відокремленого підрозділу СФНУ в Хусті",
    "check_url": "https://sfnu.ua/?rieltor=3082",
    "register_url": "https://sfnu.ua/?reestr_fdmu",
    # Register count on 2026-12-07: 24 people in Zakarpattia, only this one in Khust.
    # Not "the only agency director": Ihor Reha (Mukachevo, ir-realty) is listed as head too.
    "region_total": 24,
    "checked": "грудень 2026",
}

# Team members of the SFNU (union of real-estate specialists). Checked in the members register
# https://sfnu.ua/?reestr on 2026-12-07. Add a person only after their own register page opens.
TEAM = (
    {"name": "Андрій Кепіч", "role": "директор", "sfnu_no": "2838", "url": "https://sfnu.ua/?rieltor=3082"},
    {"name": "Олександр Рацин", "role": "агент, Виноградів", "sfnu_no": "2880", "url": "https://sfnu.ua/?rieltor=3161"},
)
