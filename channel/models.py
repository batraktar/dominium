"""Posts of the site's objects in the agency's Telegram channel."""
from django.conf import settings
from django.db import models


class ChannelPost(models.Model):
    STATUS = [("sent", "Опубліковано"), ("failed", "Помилка")]

    property = models.ForeignKey("house.Property", on_delete=models.CASCADE, related_name="channel_posts")
    text = models.TextField()
    status = models.CharField(max_length=10, choices=STATUS)
    auto = models.BooleanField(default=False, help_text="Опубліковано автоматично, а не кнопкою.")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    channel = models.CharField(max_length=100)
    message_id = models.BigIntegerField(null=True, blank=True)
    error = models.CharField(max_length=300, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        verbose_name = "Пост у каналі"
        verbose_name_plural = "Пости в каналі"

    def __str__(self):
        return f"#{self.property_id} {self.get_status_display()} {self.created_at:%d.%m %H:%M}"
