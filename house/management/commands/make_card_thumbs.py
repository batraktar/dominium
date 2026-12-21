"""Small 560 px copies of the first photo of every public object (search cards, map, strips).

    python manage.py make_card_thumbs            # only missing or outdated copies
    python manage.py make_card_thumbs --force    # rewrite all

Safe to run often (cron): a fresh copy is skipped. The site picks the copies up when the
site-data cache expires; until then cards keep the full photo.
"""
from django.core.cache import cache
from django.core.management.base import BaseCommand

from house.services.card_thumbs import make_thumb
from house.services.crm_import_policy import public_properties_queryset
from house.services.site_data import _images


class Command(BaseCommand):
    help = "Write small WebP copies of the card photos of public objects."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="Rewrite copies that are already fresh.")

    def handle(self, *args, **options):
        made = skipped = failed = 0
        for prop in public_properties_queryset().prefetch_related("images"):
            images = _images(prop)  # the same first photo the cards show
            if not images:
                continue
            try:
                if make_thumb(images[0].image.name, force=options["force"]):
                    made += 1
                else:
                    skipped += 1
            except Exception as exc:  # a broken file must not stop the rest
                failed += 1
                self.stderr.write(f"object {prop.id}: {exc}")
        if made:
            cache.delete("site-data:v1")
        self.stdout.write(f"card thumbs: made {made}, fresh {skipped}, failed {failed}")
