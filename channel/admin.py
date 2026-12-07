from django.contrib import admin

from .models import BotChat, ChannelPost, ChannelSettings, NewsItem


@admin.register(ChannelPost)
class ChannelPostAdmin(admin.ModelAdmin):
    list_display = ("kind", "property", "article", "status", "auto", "slot", "author", "created_at")
    list_filter = ("status", "auto", "kind")
    raw_id_fields = ("property", "article", "author")


@admin.register(ChannelSettings)
class ChannelSettingsAdmin(admin.ModelAdmin):
    exclude = ("telegraph_token",)


@admin.register(NewsItem)
class NewsItemAdmin(admin.ModelAdmin):
    list_display = ("title", "source", "local", "published_at")
    list_filter = ("local", "source")
    search_fields = ("title",)


@admin.register(BotChat)
class BotChatAdmin(admin.ModelAdmin):
    list_display = ("chat_id", "name", "username", "property", "lead", "updated_at")
    raw_id_fields = ("property", "lead")
