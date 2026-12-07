from django.contrib import admin

from .models import Lead, LeadNote


class LeadNoteInline(admin.TabularInline):
    model = LeadNote
    extra = 0


@admin.register(Lead)
class LeadAdmin(admin.ModelAdmin):
    list_display = ("created_at", "name", "phone", "channel", "source_label", "status", "manager")
    list_filter = ("status", "channel")
    search_fields = ("name", "phone", "email", "message")
    inlines = [LeadNoteInline]
