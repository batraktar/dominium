from django.contrib import admin

from .models import ChannelPost, ChannelSettings


@admin.register(ChannelPost)
class ChannelPostAdmin(admin.ModelAdmin):
    list_display = ("kind", "property", "article", "status", "auto", "slot", "author", "created_at")
    list_filter = ("status", "auto", "kind")
    raw_id_fields = ("property", "article", "author")


@admin.register(ChannelSettings)
class ChannelSettingsAdmin(admin.ModelAdmin):
    exclude = ("telegraph_token",)
