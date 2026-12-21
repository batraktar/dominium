"""What our CRM keeps about an object on top of the site data: who works it, its status and commission,
the people tied to it, and a feed of everything that happened. Realtsoft sync never touches these tables."""
from django.conf import settings
from django.db import models


class ObjectWork(models.Model):
    STATUS_CHOICES = [
        ("not_ready", "Не готовий"),
        ("ready", "Готовий до публікації"),
        ("verified", "Перевірений"),
        ("deposit", "Під завдатком"),
        ("sold", "Продано / здано"),
        ("withdrawn", "Знято з продажу"),
    ]
    SOURCE_CHOICES = [
        ("", "Не вказано"),
        ("call", "Дзвінок власника"),
        ("site", "Заявка з сайту"),
        ("referral", "Рекомендація"),
        ("domria", "DOM.RIA"),
        ("olx", "OLX"),
        ("street", "Оголошення / банер"),
        ("realtsoft", "Realtsoft"),
        ("other", "Інше"),
    ]
    COMMISSION_KINDS = [("percent", "%"), ("fixed", "сума")]

    property = models.OneToOneField("house.Property", on_delete=models.CASCADE, related_name="crm_work")
    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="crm_objects"
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="not_ready", db_index=True)
    commission = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    commission_kind = models.CharField(max_length=10, choices=COMMISSION_KINDS, default="percent")
    source = models.CharField(max_length=20, choices=SOURCE_CHOICES, blank=True, default="")
    note = models.TextField(blank=True, default="")
    tags = models.JSONField(default=list, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Робота з об'єктом"
        verbose_name_plural = "Робота з об'єктами"


class ObjectContact(models.Model):
    ROLE_CHOICES = [
        ("owner", "Власник"),
        ("co_owner", "Співвласник"),
        ("relative", "Родич власника"),
        ("agent", "Посередник"),
        ("contact", "Контактна особа"),
    ]

    property = models.ForeignKey("house.Property", on_delete=models.CASCADE, related_name="crm_contacts")
    person = models.ForeignKey("house.Client", on_delete=models.CASCADE, related_name="object_links")
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="owner")
    note = models.CharField(max_length=200, blank=True, default="")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["property", "person"], name="crm_contact_once")]


class ObjectEvent(models.Model):
    KIND_CHOICES = [
        ("change", "Зміна"),
        ("status", "Статус"),
        ("people", "Люди"),
        ("note", "Замітка"),
        ("sync", "Realtsoft"),
    ]

    property = models.ForeignKey("house.Property", on_delete=models.CASCADE, related_name="crm_events")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    kind = models.CharField(max_length=10, choices=KIND_CHOICES, default="change")
    text = models.TextField()
    data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
