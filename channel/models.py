"""Telegram channel of the agency: the rules of the post factory and every post that went out."""
from django.conf import settings
from django.db import models

WEEKDAYS = "1234567"  # Monday = 1 … Sunday = 7
_GN = "https://news.google.com/rss/search?q="
_UA = "&hl=uk&gl=UA&ceid=UA:uk"
DEFAULT_NEWS_SOURCES = "\n".join([
    _GN + "ринок+нерухомості+when:3d" + _UA,
    _GN + "Закарпаття+житло+when:7d" + _UA,
    _GN + "Ужгород+квартири+when:7d" + _UA,
    _GN + "ціни+на+житло+when:3d" + _UA,
    "https://www.rbc.ua/static/rss/all.ukr.rss.xml",
])


class ChannelSettings(models.Model):
    """One row (pk=1): what the factory posts, when and how often. Edited in the admin tab «Telegram»."""

    autopost = models.BooleanField(default=False, help_text="Фабрика працює сама за розкладом.")
    times = models.CharField(max_length=200, default="09:00,13:00,17:00,19:00,21:00",
                             help_text="Час публікацій за Києвом через кому: один пост на слот.")
    random_minutes = models.PositiveSmallIntegerField(
        default=40, help_text="Пост виходить у випадкову хвилину від часу слота до +стільки хвилин.")
    weekdays = models.CharField(max_length=7, default=WEEKDAYS, help_text="Дні тижня: 1 понеділок … 7 неділя.")
    max_per_day = models.PositiveSmallIntegerField(default=5)
    post_objects = models.BooleanField(default=True, help_text="Нові об'єкти з сайту.")
    post_articles = models.BooleanField(default=True, help_text="Нові статті й новини з сайту.")
    post_news = models.BooleanField(default=True, help_text="Новини ринку нерухомості з інших видань (RSS).")
    news_days = models.PositiveSmallIntegerField(default=3, help_text="Брати новини, свіжіші за стільки днів.")
    news_sources = models.TextField(blank=True, default=DEFAULT_NEWS_SOURCES,
                                    help_text="Адреси RSS, по одній у рядку.")
    news_fetched_at = models.DateTimeField(null=True, blank=True)
    team_chat_id = models.BigIntegerField(null=True, blank=True,
                                          help_text="Група менеджерів з темами: на кожного клієнта бота своя гілка.")
    team_title = models.CharField(max_length=150, blank=True, default="")
    object_days = models.PositiveSmallIntegerField(default=14, help_text="Брати об'єкти, додані за стільки днів.")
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
    KIND = [("object", "Об'єкт"), ("article", "Стаття"), ("news", "Новина")]

    kind = models.CharField(max_length=10, choices=KIND, default="object")
    property = models.ForeignKey("house.Property", on_delete=models.CASCADE, related_name="channel_posts",
                                 null=True, blank=True)
    article = models.ForeignKey("house.Article", on_delete=models.CASCADE, related_name="channel_posts",
                                null=True, blank=True)
    news = models.ForeignKey("channel.NewsItem", on_delete=models.CASCADE, related_name="channel_posts",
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
        target = f"#{self.property_id}" if self.property_id else (
            f"стаття {self.article_id}" if self.article_id else f"новина {self.news_id}")
        return f"{target} {self.get_status_display()} {self.created_at:%d.%m %H:%M}"

    def target_title(self) -> str:  # not @property: the field "property" shadows it here
        if self.property_id:
            return self.property.title
        if self.article_id:
            return self.article.title
        return self.news.title if self.news_id else ""


class NewsItem(models.Model):
    """A real-estate headline found in an RSS source; the channel posts the title and a link to it."""

    url = models.URLField(max_length=700, unique=True)
    title = models.CharField(max_length=300)
    source = models.CharField(max_length=120, blank=True, default="")
    summary = models.TextField(blank=True, default="")
    image_url = models.URLField(max_length=700, blank=True, default="")
    published_at = models.DateTimeField(db_index=True)
    local = models.BooleanField(default=False, help_text="Про Закарпаття: іде в канал першою.")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-published_at"]
        verbose_name = "Новина ринку"
        verbose_name_plural = "Новини ринку"

    def __str__(self):
        return self.title


class BotChat(models.Model):
    """A client who opened the bot (from the channel button «Залишити заявку» or directly)."""

    chat_id = models.BigIntegerField(unique=True)
    name = models.CharField(max_length=150, blank=True, default="")
    username = models.CharField(max_length=100, blank=True, default="")
    property = models.ForeignKey("house.Property", on_delete=models.SET_NULL, null=True, blank=True,
                                 related_name="bot_chats")
    lead = models.ForeignKey("crm.Lead", on_delete=models.SET_NULL, null=True, blank=True, related_name="bot_chats")
    topic_id = models.BigIntegerField(null=True, blank=True, help_text="Гілка клієнта в групі менеджерів.")
    asked_phone = models.BooleanField(default=False)
    pick = models.JSONField(default=dict, blank=True, help_text="Відповіді підбору: угода, тип, місто, кімнати, бюджет, підписка.")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Клієнт у боті"
        verbose_name_plural = "Клієнти в боті"


class TeamGroup(models.Model):
    """A group the client bot was added to; a staff member picks one as the managers' group in the admin."""

    chat_id = models.BigIntegerField(unique=True)
    title = models.CharField(max_length=150, blank=True, default="")
    is_forum = models.BooleanField(default=False, help_text="У групі ввімкнені теми (гілки).")
    can_manage_topics = models.BooleanField(default=False)
    active = models.BooleanField(default=True, help_text="Бот досі в групі.")
    seen_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Група бота"
        verbose_name_plural = "Групи бота"
