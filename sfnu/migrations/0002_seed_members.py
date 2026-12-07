"""The two people checked in the SFNU register on 2026-12-07."""
from datetime import date, datetime, timezone

from django.db import migrations

CHECKED = datetime(2026, 12, 7, 12, 0, tzinfo=timezone.utc)
PEOPLE = (
    {"full_name": "Андрій Кепіч", "role": "директор", "sfnu_no": "2838", "register_id": "3082",
     "fdmu_no": "2737", "fdmu_valid_to": date(2028, 9, 12), "is_director": True, "order": 10},
    {"full_name": "Олександр Рацин", "role": "агент, Виноградів", "sfnu_no": "2880", "register_id": "3161",
     "fdmu_no": "", "fdmu_valid_to": None, "is_director": False, "order": 20},
)


def seed(apps, schema_editor):
    Member = apps.get_model("sfnu", "Member")
    for person in PEOPLE:
        Member.objects.get_or_create(sfnu_no=person["sfnu_no"], defaults={**person, "checked_at": CHECKED})


class Migration(migrations.Migration):
    dependencies = [("sfnu", "0001_initial")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
