from django.contrib import admin

from .models import ChannelPost


@admin.register(ChannelPost)
class ChannelPostAdmin(admin.ModelAdmin):
    list_display = ("property", "status", "auto", "author", "created_at")
    list_filter = ("status", "auto")
    raw_id_fields = ("property", "author")
