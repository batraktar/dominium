import json
import os
import random
import uuid
from io import BytesIO

from django.core.files.base import ContentFile
from django.db import models
from django.urls import reverse
from django.utils import timezone
from django.utils.safestring import mark_safe
from django.utils.text import slugify
from PIL import Image


class PropertyType(models.Model):
    name = models.CharField(max_length=50)
    slug = models.SlugField(unique=True, blank=True)

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
            # якщо такий slug вже існує — додаємо "-1", "-2" і т.д.
            original_slug = self.slug
            counter = 1
            while (
                PropertyType.objects.filter(slug=self.slug).exclude(pk=self.pk).exists()
            ):
                self.slug = f"{original_slug}-{counter}"
                counter += 1
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class DealType(models.Model):
    name = models.CharField(max_length=50)  # Наприклад: Оренда / Продаж

    def __str__(self):
        return self.name


class Feature(models.Model):
    name = models.CharField(max_length=100)

    def __str__(self):
        return self.name


class Client(models.Model):
    crm_id = models.PositiveIntegerField(
        unique=True, null=True, blank=True, help_text="ID клієнта в Realtsoft; порожньо — людину додали в нашій CRM"
    )
    name = models.CharField(max_length=255, blank=True, default="")
    phone = models.CharField(max_length=50, blank=True, default="", db_index=True)
    email = models.CharField(max_length=255, blank=True, default="")
    telegram = models.CharField(max_length=100, blank=True, default="")
    note = models.TextField(blank=True, default="", help_text="Замітка для своїх")
    crm_url = models.URLField(blank=True, default="")
    raw_data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name or self.phone or f"Людина #{self.pk}"

    class Meta:
        ordering = ["-created_at"]


class Property(models.Model):
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, max_length=4569)
    address = models.CharField(max_length=255)
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    area = models.PositiveIntegerField()
    rooms = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)
    is_archived = models.BooleanField(default=False)
    featured_homepage = models.BooleanField(
        default=False,
        help_text="Відзначте, щоб показувати об'єкт у блоці «Топ 3» на головній сторінці.",
    )

    property_type = models.ForeignKey(
        "PropertyType", on_delete=models.SET_NULL, null=True, blank=True
    )
    deal_type = models.ForeignKey(
        "DealType", on_delete=models.SET_NULL, null=True, blank=True
    )
    features = models.ManyToManyField("Feature", blank=True)
    client = models.ForeignKey(
        "Client", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="properties", help_text="Власник об'єкта з CRM"
    )

    external_source = models.CharField(
        max_length=20,
        blank=True,
        default="",
        choices=[
            ("", "Власний"),
            ("realtsoft", "Realtsoft CRM"),
            ("import", "Імпорт"),
        ],
        help_text="Джерело об'єкта.",
    )
    external_id = models.CharField(
        max_length=100,
        blank=True,
        default="",
        db_index=True,
        help_text="ID об'єкта у зовнішній системі.",
    )
    price_currency = models.CharField(
        max_length=3,
        blank=True,
        default="USD",
        choices=[
            ("USD", "USD"),
            ("EUR", "EUR"),
            ("UAH", "UAH"),
        ],
        help_text="Валюта ціни.",
    )

    slug = models.SlugField(unique=True, blank=True)

    @property
    def rooms_known(self):
        """Rooms to show: land has none, and 0 means the CRM does not say."""
        from house.services.area import is_land

        return 0 if is_land(self.property_type.name if self.property_type else "") else self.rooms

    @property
    def area_label(self):
        from house.services.area import area_text

        return area_text(self.area, self.property_type.name if self.property_type else "")

    def get_absolute_url(self):
        return reverse("property_detail", kwargs={"slug": self.slug})

    def __str__(self):
        return self.title

    # Генерація slug, де замість ID використовується хеш (6 символів із UUID)
    def generate_semantic_slug(self):
        suffix = uuid.uuid4().hex[:6]
        parts = [self.area or "", self.address, f"{self.rooms}k" if self.rooms else "", suffix]
        return slugify("-".join(str(p) for p in parts if p))

    def generate_data_driven_slug(self):
        suffix = uuid.uuid4().hex[:6]
        return slugify(f"{self.title}-{self.address}-{int(self.price)}usd-{suffix}")

    def generate_branded_slug(self):
        brand_tokens = [
            "estate",
            "capital",
            "vista",
            "prime",
            "terra",
            "urbis",
            "noble",
            "domus",
            "valley",
            "atlas",
        ]
        word = random.choice(brand_tokens)
        suffix = uuid.uuid4().hex[:6]
        return slugify(f"dominium-{self.title}-{word}-{suffix}")

    def save(self, *args, keep_coordinates=True, **kwargs):
        # keep_coordinates=False: the caller (CRM sync) may clear wrong coordinates.
        creating = self.pk is None  # Чи об'єкт щойно створюється

        original_lat = None
        original_lon = None
        address_changed = creating

        if not creating and self.pk:
            try:
                original = (
                    self.__class__.objects.only("address", "latitude", "longitude")
                    .filter(pk=self.pk)
                    .first()
                )
            except Exception:
                original = None

            if original:
                address_changed = (original.address or "") != (self.address or "")
                original_lat = original.latitude
                original_lon = original.longitude

                if not address_changed and keep_coordinates:
                    if self.latitude is None and original_lat is not None:
                        self.latitude = original_lat
                    if self.longitude is None and original_lon is not None:
                        self.longitude = original_lon
            else:
                address_changed = True

        # Генеруємо slug, якщо він ще не встановлений
        if not self.slug:
            max_slug_length = self._meta.get_field("slug").max_length
            base_slug = self.generate_data_driven_slug()[:max_slug_length].rstrip("-")
            slug = base_slug
            n = 1
            while Property.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                suffix = f"-{n}"
                slug = f"{base_slug[:max_slug_length - len(suffix)]}{suffix}"
                n += 1
            self.slug = slug

        # Фінальне збереження
        super().save(*args, **kwargs)

    @property
    def images_json(self):
        """Список URL всіх зображень (використовують JS-галереї)."""
        return mark_safe(json.dumps([img.image.url for img in self.images.all()]))

    @property
    def main_image(self):
        return self.images.filter(is_main=True).first() or self.images.first()

    class Meta:
        indexes = [
            models.Index(fields=["featured_homepage"]),
            models.Index(fields=["is_archived"]),
            models.Index(fields=["price"]),
            models.Index(fields=["created_at"]),
            models.Index(fields=["deal_type"]),
            models.Index(fields=["property_type"]),
            models.Index(fields=["external_source", "external_id"]),
        ]


class ExternalProperty(models.Model):
    SOURCE_CHOICES = [
        ("realtsoft", "Realtsoft CRM"),
        ("manual", "Вручну"),
        ("import", "Імпорт"),
    ]

    crm_property_id = models.PositiveIntegerField(
        help_text="ID об'єкта в CRM (Realtsoft).",
    )
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="external_sources",
    )
    crm_url = models.URLField(
        blank=True,
        default="",
        help_text="URL об'єкта в CRM.",
    )
    crm_manager_user_id = models.PositiveIntegerField(
        null=True,
        blank=True,
        db_index=True,
        help_text="ID відповідального менеджера в Realtsoft CRM.",
    )
    crm_manager_name = models.CharField(
        max_length=255,
        blank=True,
        default="",
        help_text="Ім'я відповідального менеджера для внутрішнього використання.",
    )
    is_import_eligible = models.BooleanField(
        default=False,
        db_index=True,
        help_text="Об'єкт має налаштований CRM-тег і може бути показаний публічно.",
    )
    raw_data = models.JSONField(
        default=dict,
        blank=True,
        help_text="Оригінальні дані з CRM для історії.",
    )
    last_synced = models.DateTimeField(auto_now=True)
    sync_status = models.CharField(
        max_length=20,
        choices=[
            ("synced", "Синхронізовано"),
            ("error", "Помилка"),
            ("pending", "Очікує"),
        ],
        default="synced",
    )
    source = models.CharField(
        max_length=20,
        choices=SOURCE_CHOICES,
        default="realtsoft",
    )

    class Meta:
        unique_together = [("crm_property_id", "source")]
        indexes = [
            models.Index(fields=["crm_property_id"]),
            models.Index(fields=["source"]),
            models.Index(fields=["last_synced"]),
        ]

    def __str__(self):
        return f"ExternalProperty {self.crm_property_id} ({self.source}) → {self.property}"


class HomepageHighlightSettings(models.Model):
    """Правила автоматичного відбору об'єктів для головної сторінки."""

    limit = models.PositiveSmallIntegerField(
        default=3,
        help_text="Скільки об'єктів показувати на головній (використовується, якщо недостатньо ручного вибору).",
    )
    price_min = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Мінімальна ціна (USD). Залиште порожнім, щоб не обмежувати.",
    )
    price_max = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Максимальна ціна (USD). Залиште порожнім, щоб не обмежувати.",
    )
    region_keyword = models.CharField(
        max_length=255,
        blank=True,
        help_text="Ключове слово/район для пошуку в адресі (наприклад, «Київ», «Поділ»).",
    )
    property_types = models.ManyToManyField(
        PropertyType,
        blank=True,
        help_text="Якщо обрано — підбірка буде обмежена цими типами нерухомості.",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Налаштування головної підбірки"
        verbose_name_plural = "Налаштування головної підбірки"

    def __str__(self):
        return "Налаштування головної сторінки"


class PropertyImage(models.Model):
    property = models.ForeignKey(
        Property, related_name="images", on_delete=models.CASCADE
    )
    # 1. upload_to залишаємо ту саму папку — більше не дублюємо
    image = models.ImageField(upload_to="property_images/")
    is_main = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "-id"]

    def save(self, *args, **kwargs):
        if self.is_main:
            # обнуляємо всі інші головні фото цього property
            PropertyImage.objects.filter(property=self.property, is_main=True).update(
                is_main=False
            )
        if self.sort_order == 0:
            max_order = (
                PropertyImage.objects.filter(property=self.property)
                .aggregate(models.Max("sort_order"))
                .get("sort_order__max")
            )
            self.sort_order = (max_order or 0) + 1

        if self.image and not self.image.name.endswith(".webp"):
            filename = os.path.basename(self.image.name)
            self.image = self.convert_to_webp(self.image, filename)

        super().save(*args, **kwargs)

    def convert_to_webp(self, image_field, filename):
        img = Image.open(image_field)

        max_width = 1280
        if img.width > max_width:
            height = int((max_width / img.width) * img.height)
            img = img.resize((max_width, height), Image.LANCZOS)

        img = img.convert("RGB")

        buffer = BytesIO()
        img.save(buffer, format="WEBP", quality=70, method=6)

        # filename уже без шляху, наприклад 'aed02f3....webp'
        webp_name = filename.rsplit(".", 1)[0] + ".webp"

        # повертаємо ContentFile — Django додасть 'property_images/' з upload_to
        return ContentFile(buffer.getvalue(), name=webp_name)


class AppSettings(models.Model):
    key = models.CharField(max_length=100, unique=True)
    value = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Setting: {self.key}"

    class Meta:
        verbose_name = "Налаштування додатку"
        verbose_name_plural = "Налаштування додатку"

    @classmethod
    def get(cls, key, default=None):
        try:
            return cls.objects.get(key=key).value
        except cls.DoesNotExist:
            return default

    @classmethod
    def set(cls, key, value):
        obj, _ = cls.objects.update_or_create(key=key, defaults={"value": value})
        return obj


class SearchConsoleSettings(models.Model):
    site_url = models.CharField(max_length=255, default="sc-domain:dominium.com.ua")
    service_account_json = models.TextField(blank=True)
    cache_seconds = models.PositiveIntegerField(default=900)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Google Search Console"
        verbose_name_plural = "Google Search Console"

    def __str__(self):
        return "Google Search Console"


class TelegramNotificationTemplate(models.Model):
    name = models.CharField(max_length=100)
    event_type = models.CharField(max_length=50, choices=[
        ("new_property", "Новий об'єкт"),
        ("price_changed", "Зміна ціни"),
        ("new_inquiry", "Нова заявка"),
        ("status_changed", "Зміна статусу"),
    ])
    template = models.TextField(
        help_text="Шаблон повідомлення. Доступні змінні: {title}, {price}, {address}, {rooms}, {area}, {link}"
    )
    is_active = models.BooleanField(default=True)
    sort_order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.get_event_type_display()})"

    class Meta:
        ordering = ["sort_order", "name"]
        verbose_name = "Шаблон повідомлення"
        verbose_name_plural = "Шаблони повідомлень"


class Article(models.Model):
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True)
    summary = models.CharField(max_length=500)
    body = models.TextField()
    cover_image = models.ImageField(upload_to="article_covers/", blank=True)
    seo_title = models.CharField(max_length=200, blank=True)
    seo_description = models.CharField(max_length=320, blank=True)
    is_published = models.BooleanField(default=False, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-published_at", "-updated_at"]

    def save(self, *args, **kwargs):
        if self.is_published and self.published_at is None:
            self.published_at = timezone.now()
        elif not self.is_published:
            self.published_at = None
        super().save(*args, **kwargs)

    def get_absolute_url(self):
        return reverse("article_detail", kwargs={"slug": self.slug})

    def __str__(self):
        return self.title


class ArticleImage(models.Model):
    article = models.ForeignKey(
        Article, related_name="images", on_delete=models.CASCADE
    )
    image = models.ImageField(upload_to="article_images/")
    alt_text = models.CharField(max_length=200, blank=True)
    caption = models.CharField(max_length=500, blank=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]

    def __str__(self):
        return f"{self.article}: {self.alt_text or self.image.name}"


class ArticleEvent(models.Model):
    EVENT_TYPES = [
        ("view", "Перегляд статті"),
        ("internal_click", "Перехід зі статті"),
        ("site_page_view", "Наступна сторінка"),
        ("favorite", "Додавання в обране"),
        ("consultation", "Заявка"),
    ]

    article = models.ForeignKey(Article, related_name="events", on_delete=models.CASCADE)
    session_id = models.CharField(max_length=64, db_index=True)
    event_type = models.CharField(max_length=24, choices=EVENT_TYPES, db_index=True)
    target_path = models.CharField(max_length=500, blank=True)
    property_id = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [models.Index(fields=["article", "created_at"], name="house_artic_article_05563c_idx")]
        constraints = [
            models.UniqueConstraint(
                fields=["article", "session_id", "event_type", "target_path", "property_id"],
                name="unique_article_journey_event",
            )
        ]


class JourneySession(models.Model):
    session_id = models.CharField(max_length=64, unique=True)
    visitor_id = models.CharField(max_length=64, blank=True, db_index=True)
    user = models.ForeignKey(
        "accounts.CustomUser", null=True, blank=True, on_delete=models.SET_NULL,
        related_name="journey_sessions",
    )
    customer_name = models.CharField(max_length=150, blank=True)
    customer_phone = models.CharField(max_length=30, blank=True, db_index=True)
    customer_email = models.EmailField(blank=True, db_index=True)
    first_path = models.CharField(max_length=500, blank=True)
    referrer_host = models.CharField(max_length=255, blank=True)
    utm_source = models.CharField(max_length=100, blank=True)
    utm_medium = models.CharField(max_length=100, blank=True)
    utm_campaign = models.CharField(max_length=150, blank=True)
    utm_content = models.CharField(max_length=150, blank=True)
    utm_term = models.CharField(max_length=150, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True, db_index=True)
    user_agent = models.CharField(max_length=500, blank=True)
    first_seen_at = models.DateTimeField(auto_now_add=True, db_index=True)
    last_seen_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        ordering = ["-last_seen_at"]


class JourneyEvent(models.Model):
    EVENT_TYPES = [
        ("page_view", "Перегляд сторінки"),
        ("search", "Пошук"),
        ("property_view", "Перегляд об'єкта"),
        ("article_view", "Перегляд статті"),
        ("internal_click", "Внутрішній перехід"),
        ("favorite", "Обране"),
        ("contact_click", "Контакт"),
        ("consultation", "Заявка"),
        ("auth_start", "Початок входу"),
        ("auth_success", "Успішний вхід"),
        ("auth_failure", "Помилка входу"),
    ]

    event_id = models.UUIDField(unique=True, editable=False)
    session = models.ForeignKey(JourneySession, related_name="events", on_delete=models.CASCADE)
    event_type = models.CharField(max_length=32, choices=EVENT_TYPES, db_index=True)
    tab_id = models.CharField(max_length=64, blank=True, db_index=True)
    path = models.CharField(max_length=500)
    target_path = models.CharField(max_length=500, blank=True)
    property = models.ForeignKey(Property, null=True, blank=True, on_delete=models.SET_NULL)
    article = models.ForeignKey(Article, null=True, blank=True, on_delete=models.SET_NULL)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["session", "created_at"], name="house_journ_session_6b13e1_idx"),
            models.Index(fields=["event_type", "created_at"], name="house_journ_event_t_77babb_idx"),
        ]
