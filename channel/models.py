"""Telegram channel of the agency: the rules of the post factory and every post that went out."""
from django.conf import settings
from django.db import models

WEEKDAYS = "1234567"  # Monday = 1 … Sunday = 7


class ChannelSettings(models.Model):
    """One row (pk=1): what the factory posts, when and how often. Edited in the admin tab «Telegram»."""

    autopost = models.BooleanField(default=False, help_text="Фабрика працює сама за розкладом.")
    times = models.CharField(max_length=200, default="10:00,14:00,19:00",
                             help_text="Час публікацій за Києвом через кому: один пост на слот.")
    weekdays = models.CharField(max_length=7, default=WEEKDAYS, help_text="Дні тижня: 1 — понеділок … 7 — неділя.")
    max_per_day = models.PositiveSmallIntegerField(default=3)
    post_objects = models.BooleanField(default=True, help_text="Нові об'єкти з сайту.")
    post_articles = models.BooleanField(default=True, help_text="Нові статті й новини з сайту.")
    object_days = models.PositiveSmallIntegerField(default=3, help_text="Брати об'єкти, додані за стільки днів.")
    article_days = models.PositiveSmallIntegerField(default=14, help_text="Брати статті, опубліковані за стільки днів.")
    telegraph_share = models.PositiveSmallIntegerField(
        default=30, help_text="Скільки статей (у %) іде в канал сторінкою Telegraph, а не посиланням на сайт.")
    telegraph_author = models.CharField(max_length=100, default="DOMINIUM · Нерухомість Закарпаття")
    telegraph_token = models.CharField(max_length=100, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Правила Telegram-каналу"
        verbose_name_plural = "Правила Telegram-каналу"

    @classmethod
    def load(cls) -> "ChannelSettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class ChannelPost(models.Model):
    STATUS = [("sent", "Опубліковано"), ("failed", "Помилка")]
    KIND = [("object", "Об'єкт"), ("article", "Стаття")]

    kind = models.CharField(max_length=10, choices=KIND, default="object")
    property = models.ForeignKey("house.Property", on_delete=models.CASCADE, related_name="channel_posts",
                                 null=True, blank=True)
    article = models.ForeignKey("house.Article", on_delete=models.CASCADE, related_name="channel_posts",
                                null=True, blank=True)
    text = models.TextField()
    status = models.CharField(max_length=10, choices=STATUS)
    auto = models.BooleanField(default=False, help_text="Опубліковано фабрикою, а не кнопкою.")
    slot = models.CharField(max_length=5, blank=True, default="", help_text="Слот розкладу, напр. 14:00.")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    channel = models.CharField(max_length=100)
    message_id = models.BigIntegerField(null=True, blank=True)
    telegraph_url = models.URLField(blank=True, default="")
    error = models.CharField(max_length=300, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name = "Пост у каналі"
        verbose_name_plural = "Пости в каналі"

    def __str__(self):
        target = f"#{self.property_id}" if self.property_id else f"стаття {self.article_id}"
        return f"{target} {self.get_status_display()} {self.created_at:%d.%m %H:%M}"

    def target_title(self) -> str:  # not @property: the field "property" shadows it here
        if self.property_id:
            return self.property.title
        return self.article.title if self.article_id else ""
