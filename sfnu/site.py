"""What the home page card «Сертифіковано» shows, read from the admin list."""
from dominium_backend.certs import CERT

from .models import Member


def certificate_context() -> dict:
    members = list(Member.objects.filter(visible=True))
    director = next((m for m in members if m.is_director and m.fdmu_no), None)
    cert = None
    if director:
        cert = {**CERT, "holder": director.full_name, "fdmu_no": director.fdmu_no,
                "valid_to": director.fdmu_valid_to.strftime("%d.%m.%Y") if director.fdmu_valid_to else "",
                "sfnu_no": director.sfnu_no, "check_url": director.url}
    return {"cert": cert, "sfnu_team": members}
