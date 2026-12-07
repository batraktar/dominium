"""People of the agency in the SFNU register (union of real-estate specialists of Ukraine).

Shown on the home page in the card «Сертифіковано». Managed in the admin tab «Сертифікати»:
the number is typed, the rest comes from the public register (see registry.py)."""
from django.db import models

PROFILE_URL = "https://sfnu.ua/?rieltor={}"


class Member(models.Model):
    full_name = models.CharField("Ім'я на сайті", max_length=80)
    role = models.CharField("Підпис", max_length=80, blank=True)
    sfnu_no = models.CharField("Свідоцтво члена СФНУ, №", max_length=10, unique=True)
    register_id = models.CharField("Номер сторінки в реєстрі", max_length=10)
    fdmu_no = models.CharField("Кваліфікаційний сертифікат, №", max_length=10, blank=True)
    fdmu_valid_to = models.DateField("Сертифікат дійсний до", null=True, blank=True)
    is_director = models.BooleanField("Директор агенції", default=False)
    visible = models.BooleanField("Показувати на сайті", default=True)
    order = models.PositiveSmallIntegerField("Порядок", default=100)
    checked_at = models.DateTimeField("Звірено з реєстром", null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-is_director", "order", "id")
        verbose_name = "Член СФНУ"
        verbose_name_plural = "Члени СФНУ"

    def __str__(self):
        return f"{self.full_name} №{self.sfnu_no}"

    @property
    def url(self) -> str:
        return PROFILE_URL.format(self.register_id)
