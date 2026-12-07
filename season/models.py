"""Seasonal decoration of the public site, set in the admin tab «Сніг»."""
from datetime import date

from django.db import models

WINTER_MONTHS = {12, 1, 2}

# Field: (min, max) in percent of the normal snow. The admin and the API use the same limits.
LIMITS = {"amount": (10, 300), "speed": (30, 300), "wind": (0, 300), "size": (50, 250),
          "opacity": (30, 100), "pile": (0, 200)}


class SnowSettings(models.Model):
    MODES = [("auto", "Сам: з 1 грудня до кінця лютого"), ("winter", "Завжди"), ("off", "Вимкнено")]
    LOOKS = [("dots", "Пухнасті крапки"), ("crystals", "Сніжинки-кристали"), ("mix", "Мікс")]

    mode = models.CharField(max_length=10, choices=MODES, default="auto")
    amount = models.PositiveSmallIntegerField(default=100)
    speed = models.PositiveSmallIntegerField(default=100)
    wind = models.PositiveSmallIntegerField(default=100)
    size = models.PositiveSmallIntegerField(default=100)
    opacity = models.PositiveSmallIntegerField(default=100)
    pile = models.PositiveSmallIntegerField(default=100)
    look = models.CharField(max_length=10, choices=LOOKS, default="dots")
    color = models.CharField(max_length=7, default="#ffffff")
    shake = models.BooleanField(default=True)
    near = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Сніг на сайті"
        verbose_name_plural = "Сніг на сайті"

    @classmethod
    def load(cls) -> "SnowSettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def active(self, today: date | None = None) -> bool:
        if self.mode == "off":
            return False
        if self.mode == "winter":
            return True
        return (today or date.today()).month in WINTER_MONTHS
