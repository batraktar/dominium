"""Leads inbox: every request from the site and every call a manager adds, with a status.

Works next to Realtsoft: nothing here reads or writes Realtsoft.
"""
from django.conf import settings
from django.db import models


class Lead(models.Model):
    STATUS_CHOICES = [
        ("new", "Нова"),
        ("in_progress", "У роботі"),
        ("showing", "Показ"),
        ("deal", "Угода"),
        ("lost", "Відмова"),
    ]
    CHANNEL_CHOICES = [
        ("site_form", "Заявка з сайту"),
        ("phone", "Дзвінок"),
        ("messenger", "Месенджер"),
        ("domria", "DOM.RIA"),
        ("olx", "OLX"),
        ("walk_in", "Прийшов в офіс"),
        ("other", "Інше"),
    ]

    name = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=30, blank=True, db_index=True)
    email = models.EmailField(blank=True)
    message = models.TextField(blank=True)
    channel = models.CharField(max_length=20, choices=CHANNEL_CHOICES, default="site_form")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="new", db_index=True)
    property = models.ForeignKey(
        "house.Property", null=True, blank=True, on_delete=models.SET_NULL, related_name="leads"
    )
    property_url = models.CharField(max_length=500, blank=True)
    source_label = models.CharField(max_length=150, blank=True)
    utm_source = models.CharField(max_length=100, blank=True)
    utm_medium = models.CharField(max_length=100, blank=True)
    utm_campaign = models.CharField(max_length=150, blank=True)
    journey_session = models.ForeignKey(
        "house.JourneySession", null=True, blank=True, on_delete=models.SET_NULL, related_name="leads"
    )
    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="crm_leads"
    )
    crm_manager_name = models.CharField(max_length=150, blank=True, help_text="Менеджер об'єкта з Realtsoft")
    next_action_at = models.DateTimeField(null=True, blank=True, db_index=True)
    next_action = models.CharField(max_length=200, blank=True)
    lost_reason = models.CharField(max_length=200, blank=True)
    reminded_at = models.DateTimeField(null=True, blank=True)
    nudged_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Заявка"
        verbose_name_plural = "Заявки"

    def __str__(self):
        return f"{self.name or self.phone or 'Заявка'} · {self.get_status_display()}"


class LeadNote(models.Model):
    lead = models.ForeignKey(Lead, related_name="notes", on_delete=models.CASCADE)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class Deal(models.Model):
    """A sale or a rent a manager is working on, from first showing to the notary."""
    STAGE_CHOICES = [
        ("new", "Новий"),
        ("showing", "Показ"),
        ("negotiation", "Переговори"),
        ("deposit", "Завдаток"),
        ("notary", "Нотаріус"),
        ("won", "Закрито"),
        ("lost", "Зірвалась"),
    ]
    CLOSED = ("won", "lost")
    KIND_CHOICES = [("sale", "Продаж"), ("rent", "Оренда")]
    CURRENCY_CHOICES = [("USD", "$"), ("UAH", "грн"), ("EUR", "€")]

    title = models.CharField(max_length=200, blank=True)
    kind = models.CharField(max_length=10, choices=KIND_CHOICES, default="sale")
    stage = models.CharField(max_length=20, choices=STAGE_CHOICES, default="new", db_index=True)
    client_name = models.CharField(max_length=150, blank=True)
    client_phone = models.CharField(max_length=30, blank=True, db_index=True)
    property = models.ForeignKey("house.Property", null=True, blank=True, on_delete=models.SET_NULL, related_name="deals")
    lead = models.ForeignKey(Lead, null=True, blank=True, on_delete=models.SET_NULL, related_name="deals")
    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="crm_deals"
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, choices=CURRENCY_CHOICES, default="USD")
    commission = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    expected_close = models.DateField(null=True, blank=True)
    next_action = models.CharField(max_length=200, blank=True)
    next_action_at = models.DateTimeField(null=True, blank=True, db_index=True)
    reminded_at = models.DateTimeField(null=True, blank=True)
    lost_reason = models.CharField(max_length=200, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        verbose_name = "Угода"
        verbose_name_plural = "Угоди"

    def __str__(self):
        return f"{self.title or self.client_name or 'Угода'} · {self.get_stage_display()}"


class DealEvent(models.Model):
    """History of a deal: notes and every stage change, so the owner sees who moved what."""
    KIND_CHOICES = [("note", "Нотатка"), ("stage", "Етап"), ("created", "Створено")]

    deal = models.ForeignKey(Deal, related_name="events", on_delete=models.CASCADE)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    kind = models.CharField(max_length=10, choices=KIND_CHOICES, default="note")
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


from .models_work import ObjectContact, ObjectEvent, ObjectWork  # noqa: E402,F401
