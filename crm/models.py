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
