from __future__ import annotations

import logging
import traceback
from decimal import Decimal, InvalidOperation
from typing import Any

import requests
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from PIL import Image as PILImage
from io import BytesIO

from house.models import (
    Client,
    DealType,
    ExternalProperty,
    Property,
    PropertyImage,
    PropertyType,
)
from house.services.realtsoft_client import (
    RealtsoftAPIError,
    get_realtsoft_client,
    is_realtsoft_sync_enabled,
)
from house.services.area import is_land
from house.services.crm_import_policy import get_crm_import_tag, has_crm_import_tag
from house.services.crm_reconcile import archive_missing, crm_created_at
from house.services.crm_locality import (
    KNOWN_CITY_NAMES,
    clean_coordinates,
    clean_title,
    resolve_locality,
    street_without_settlement,
)
from house.utils.sanitization import sanitize_rich_text

logger = logging.getLogger(__name__)

REALTY_TYPE_MAP = {
    "1": "Квартира",
    "2": "Кімната",
    "3": "Будинок",
    "4": "Квартира",  # апартаменти
    "5": "Будинок",  # вілла, котедж
    "6": "Квартира",  # пентхаус
    "7": "Будинок",  # таунхаус
    "8": "Будинок",  # дуплекс
    "10": "Офіс",
    "11": "Торгівельна площа",
    "12": "Складське приміщення",
    "13": "Виробниче приміщення",
    "14": "Об'єкт сфери харчування",
    "15": "Об'єкт сфери обслуговування",
    "16": "Інший об'єкт",
    "17": "Інший об'єкт",  # база відпочинку
    "18": "Комерційна нерухомість",  # магазин, приміщення під комерцію
    "19": "Комерційна нерухомість",
    "20": "Земля під інд. будівництво",
    "21": "Земля під сад, город",
    "22": "Земля сільгосппризначення",
    "23": "Земля комерційного призначення",
    "30": "Об'єкт сфери обслуговування",  # СТО
    "32": "Об'єкт сфери обслуговування",  # автомийка
    "33": "Інший об'єкт",  # гараж
}

# the site shows sales and monthly rent; everything tagged in the CRM goes live (owner, 14.12)
SUPPORTED_DEAL_IDS = {"1", "2"}

CITY_NAME_MAP = KNOWN_CITY_NAMES

DEAL_TYPE_MAP = {
    "1": "Продаж",
    "2": "Оренда",
    "3": "Посуточно",
}

CURRENCY_MAP = {
    "1": "EUR",
    "2": "UAH",
    "3": "USD",
}


def _safe_int(value: Any, default: int = 0) -> int:
    if value is None:
        return default
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _safe_decimal(value: Any) -> Decimal | None:
    if value is None:
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return None


def _resolve_crm_manager(
    item: dict,
    crm_client,
    cache: dict[int, str | None] | None = None,
) -> tuple[int | None, str | None]:
    manager_id = _safe_int(
        item.get("responsible_user_id")
        or item.get("feed_user_id")
        or item.get("user_id")
    )
    if not manager_id:
        return None, ""

    manager_cache = cache if cache is not None else {}
    if manager_id in manager_cache:
        return manager_id, manager_cache[manager_id]

    try:
        manager = crm_client.get_user(manager_id)
        manager_name = str(manager.get("name") or "").strip()
    except RealtsoftAPIError:
        logger.warning("Не вдалося отримати менеджера CRM#%s", manager_id)
        manager_name = None

    manager_cache[manager_id] = manager_name
    return manager_id, manager_name


from house.utils.resolve import resolve_property_type as _resolve_type, resolve_deal_type as _resolve_deal


def _download_image(url: str, timeout: int = 10) -> bytes | None:
    try:
        response = requests.get(url, timeout=timeout, verify=False)
        response.raise_for_status()
        return response.content
    except requests.RequestException:
        return None


def _convert_to_webp(image_bytes: bytes, filename: str) -> ContentFile | None:
    try:
        img = PILImage.open(BytesIO(image_bytes))
        max_width = 1280
        if img.width > max_width:
            height = int((max_width / img.width) * img.height)
            img = img.resize((max_width, height), PILImage.LANCZOS)
        img = img.convert("RGB")
        buffer = BytesIO()
        img.save(buffer, format="WEBP", quality=70, method=6)
        webp_name = filename.rsplit(".", 1)[0] + ".webp" if "." in filename else f"{filename}.webp"
        return ContentFile(buffer.getvalue(), name=webp_name)
    except Exception:
        return None


def _extract_crm_images(item: dict) -> list[str]:
    images = []
    images_data = item.get("images")
    if isinstance(images_data, list):
        for img in images_data:
            if isinstance(img, dict):
                watermark_url = img.get("watermarkFileUrl")
                if watermark_url and isinstance(watermark_url, str) and watermark_url.startswith("http"):
                    images.append(watermark_url)
                else:
                    file_url = img.get("fileUrl")
                    if file_url and isinstance(file_url, str) and file_url.startswith("http"):
                        images.append(file_url)
    
    if not images:
        preview = item.get("preview")
        if isinstance(preview, str) and preview.startswith("http"):
            images.append(preview)
    
    return images


def _should_import(item: dict, required_tag: str | None = None) -> bool:
    deal_id = str(item.get("deal") or "")
    return deal_id in SUPPORTED_DEAL_IDS and has_crm_import_tag(item, required_tag)


def _prepare_images(crm_id: int, image_urls: list[str]) -> list[ContentFile]:
    prepared = []
    for idx, url in enumerate(image_urls):
        image_bytes = _download_image(url, timeout=10)
        if not image_bytes:
            continue
        webp_content = _convert_to_webp(image_bytes, f"crm_{crm_id}_{idx}")
        if webp_content:
            prepared.append(webp_content)
    return prepared


def _text_to_html(text: str) -> str:
    """Convert plain text with newlines to HTML paragraphs."""
    if not text or not text.strip():
        return ""

    import re

    text = text.strip()

    paragraphs = re.split(r'\r?\n\r?\n+', text)

    html_parts = []
    for para in paragraphs:
        para = para.strip()
        if not para:
            continue

        lines = re.split(r'\r?\n', para)
        lines = [line.strip() for line in lines]
        lines = [line for line in lines if line]

        if lines:
            html_parts.append('<p>' + '<br>'.join(lines) + '</p>')

    html = ''.join(html_parts)

    return sanitize_rich_text(html)


def _map_crm_item_to_property(item: dict) -> dict:
    realty_type_id = str(item.get("realty_type") or "")
    deal_id = str(item.get("deal") or "")

    # Realtsoft keeps the price per m² in "price" when price_kind is "per_sqr";
    # the full price of the object is always in "price_per_object".
    price = _safe_decimal(item.get("price_per_object"))
    if not price or price <= 0:
        price = _safe_decimal(item.get("price"))
    if price is None:
        price = Decimal("0")

    area = _safe_int(item.get("area_total") or item.get("area"))
    rooms = _safe_int(item.get("room_count") or item.get("rooms"))

    title = clean_title(
        item.get("name")
        or item.get("title")
        or item.get("pdf_title")
        or ""
    )
    if not title:
        type_name = REALTY_TYPE_MAP.get(realty_type_id, "Об'єкт")
        address_parts = _build_address_parts(item)
        title = f"{type_name} — {', '.join(address_parts)}" if address_parts else type_name

    address_parts = _build_address_parts(item)
    address = ", ".join(address_parts) if address_parts else "Не вказано"

    description = _text_to_html(
        item.get("description")
        or item.get("feed_text")
        or ""
    )

    latitude, longitude = clean_coordinates(item)

    currency_code = CURRENCY_MAP.get(str(item.get("price_currency_id") or ""), "USD")

    property_type_name = REALTY_TYPE_MAP.get(realty_type_id)
    deal_type_name = DEAL_TYPE_MAP.get(deal_id)

    images = _extract_crm_images(item)

    client_id = _safe_int(item.get("client_id"))

    return {
        "title": title[:255],
        "description": description[:4569],
        "address": address[:255],
        "price": price,
        # 0 = the CRM does not say; the site then shows nothing instead of a made-up «1»
        "area": area,
        "rooms": 0 if is_land(property_type_name) else rooms,
        "latitude": latitude,
        "longitude": longitude,
        "property_type_name": property_type_name,
        "deal_type_name": deal_type_name,
        "price_currency": currency_code,
        "images": images,
        "client_id": client_id,
    }


def _safe_float(value) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _build_address_parts(item: dict, use_consensus: bool = True) -> list[str]:
    """Public address: settlement, street and house number.

    The apartment number stays only in the stored CRM payload: the address is
    shown to every visitor, and an exact flat number does not belong there.
    """
    parts = []
    city = resolve_locality(item, use_consensus=use_consensus)
    street = street_without_settlement(item)
    house_num = str(item.get("house_num") or "").strip()

    if city:
        parts.append(city)

    if street and street.casefold() != city.casefold():
        addr = street
        if house_num:
            addr = f"{street}, {house_num}"
        parts.append(addr)

    return parts


def _extract_crm_items_images(item: dict) -> list[str]:
    return _extract_crm_images(item)


def _sync_client(raw_item: dict, crm_client, stdout, dry_run: bool = False) -> "Client | None":
    client_crm_id = _safe_int(raw_item.get("client_id"))
    if not client_crm_id:
        return None

    if dry_run:
        return None

    client_obj, created = Client.objects.get_or_create(
        crm_id=client_crm_id,
        defaults={
            "crm_url": f"https://crm-dominium.realtsoft.net/client/{client_crm_id}",
            "raw_data": raw_item,
        },
    )

    if (created or not client_obj.name) and crm_client is not None:
        try:
            response = crm_client.call("client/index", {"id": str(client_crm_id)})
            clients = response if isinstance(response, list) else response.get("data") or []
            matched = [c for c in clients if c.get("id") == client_crm_id]
            if matched:
                c = matched[0]
                client_obj.name = c.get("name") or ""
                phones = c.get("phones") or []
                client_obj.phone = phones[0] if phones else ""
                client_obj.email = c.get("email") or ""
                client_obj.raw_data = c
                client_obj.save(update_fields=["name", "phone", "email", "raw_data"])
                if created:
                    stdout.write(f"    Новий клієнт: CRM#{client_crm_id} — {client_obj.name}")
        except Exception:
            pass

    return client_obj


class Command(BaseCommand):
    help = "Синхронізація об'єктів нерухомості з Realtsoft CRM"

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Показати що буде зроблено без реальних змін.",
        )
        parser.add_argument(
            "--per-page",
            type=int,
            default=getattr(settings, "REALTSOFT_DEFAULT_PER_PAGE", 150),
            help="Кількість об'єктів на сторінку (макс. 150).",
        )
        parser.add_argument(
            "--max-pages",
            type=int,
            default=0,
            help="Макс. кількість сторінок (0 = без обмежень).",
        )
        parser.add_argument(
            "--new-only",
            action="store_true",
            help="Імпортувати лише нові об'єкти й зупинитися на відомих CRM ID.",
        )

    def handle(self, *args, **options):
        lock_id = 731946281
        lock_acquired = False
        if connection.vendor == "postgresql":
            with connection.cursor() as cursor:
                cursor.execute("SELECT pg_try_advisory_lock(%s)", [lock_id])
                lock_acquired = cursor.fetchone()[0]

        if connection.vendor == "postgresql" and not lock_acquired:
            self.stdout.write(self.style.WARNING("Realtsoft sync вже виконується. Повторний запуск пропущено."))
            return

        try:
            return self._run_sync(*args, **options)
        finally:
            if lock_acquired:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_advisory_unlock(%s)", [lock_id])

    def _run_sync(self, *args, **options):
        dry_run = options["dry_run"]
        per_page = min(options["per_page"], 150)
        max_pages = options["max_pages"]
        new_only = options["new_only"]

        if not is_realtsoft_sync_enabled() and not dry_run:
            self.stderr.write(self.style.WARNING("REALTSOFT_SYNC_ENABLED=0. Sync зупинено."))
            return

        try:
            client = get_realtsoft_client()
        except RealtsoftAPIError as exc:
            raise CommandError(str(exc))

        self.stdout.write(self.style.HTTP_INFO("Починаю sync з Realtsoft CRM..."))

        known_through_id = (
            ExternalProperty.objects.filter(source="realtsoft")
            .order_by("-crm_property_id")
            .values_list("crm_property_id", flat=True)
            .first()
            or 0
        )
        self._known_through_id = known_through_id
        if new_only:
            if not known_through_id:
                self.stdout.write(self.style.WARNING(
                    "--new-only пропущено: спочатку потрібен базовий повний імпорт."
                ))
                return

        created_count = 0
        updated_count = 0
        unchanged_count = 0
        error_count = 0
        skipped_count = 0
        page = 1
        total_fetched = 0
        full_list = not new_only  # False as soon as the list was not read to its end
        seen_crm_ids: set[int] = set()
        manager_cache: dict[int, str | None] = {}
        import_tag = get_crm_import_tag()
        self.stdout.write(f"  Фільтр CRM-тега: {import_tag}")

        while True:
            if max_pages and page > max_pages:
                full_list = False
                break

            try:
                response = client.search_estate(page=page, per_page=per_page)
            except RealtsoftAPIError as exc:
                raise CommandError(f"Помилка API на сторінці {page}: {exc}") from exc

            items = response if isinstance(response, list) else response.get("data") or response.get("items") or []

            if not items:
                break

            item_ids = [_safe_int(item.get("id")) for item in items]
            known_ids = [crm_id for crm_id in item_ids if crm_id]
            fresh_ids = set(known_ids) - seen_crm_ids
            if known_ids and not fresh_ids:
                self.stdout.write(
                    self.style.WARNING(
                        f"  Сторінка {page}: CRM повторила вже отримані ID, sync завершено"
                    )
                )
                break
            seen_crm_ids.update(fresh_ids)
            if new_only and known_ids and all(
                crm_id <= known_through_id for crm_id in known_ids
            ):
                self.stdout.write(f"  Сторінка {page}: усі ID вже відомі, перевірку завершено")
                break

            self.stdout.write(f"  Сторінка {page}: {len(items)} об'єктів")

            for item in items:
                crm_id = item.get("id")
                if crm_id is None:
                    continue
                if new_only and _safe_int(crm_id) <= known_through_id:
                    continue

                try:
                    result = self._sync_single_item(
                        client,
                        item,
                        dry_run,
                        manager_cache=manager_cache,
                        import_tag=import_tag,
                    )
                    if result == "created":
                        created_count += 1
                    elif result == "updated":
                        updated_count += 1
                    elif result == "unchanged":
                        unchanged_count += 1
                    elif result == "skipped":
                        skipped_count += 1
                except Exception as exc:
                    error_count += 1
                    self.stderr.write(
                        self.style.ERROR(f"  Помилка для CRM ID {crm_id}: {exc}")
                    )
                    logger.exception("Sync error for CRM ID %s", crm_id)

            total_fetched += len(items)

            if len(items) == 0:
                break

            page += 1

        gone_count, gone_warning = (
            archive_missing(client, seen_crm_ids, per_page=per_page, dry_run=dry_run) if full_list else (0, "")
        )
        if gone_warning:
            self.stderr.write(self.style.ERROR(f"  {gone_warning}"))

        summary = (
            f"\nSync завершено: отримано {total_fetched}, "
            f"створено {created_count}, оновлено {updated_count}, "
            f"без змін {unchanged_count}, пропущено {skipped_count}, "
            f"знято з сайту {gone_count}, "
            f"помилок {error_count}"
        )

        if dry_run:
            summary = f"[DRY RUN] {summary}"

        self.stdout.write(self.style.SUCCESS(summary))

    def _sync_single_item(
        self,
        client,
        item: dict,
        dry_run: bool,
        manager_cache: dict[int, str | None] | None = None,
        import_tag: str | None = None,
    ) -> str:
        crm_id = int(item["id"])

        eligible = _should_import(item, import_tag) and bool(_extract_crm_images(item))
        existing_ext = (
            ExternalProperty.objects.select_related("property")
            .filter(crm_property_id=crm_id, source="realtsoft")
            .first()
        )
        if not eligible:
            if existing_ext:
                was_public = existing_ext.is_import_eligible or not existing_ext.property.is_archived
                if not dry_run:
                    if not existing_ext.property.is_archived:
                        existing_ext.property.is_archived = True
                        existing_ext.property.save(update_fields=["is_archived"])
                    existing_ext.is_import_eligible = False
                    existing_ext.raw_data = item
                    existing_ext.save(
                        update_fields=["is_import_eligible", "raw_data", "last_synced"]
                    )
                return "updated" if was_public else "skipped"
            return "skipped"

        mapped = _map_crm_item_to_property(item)
        manager_user_id, manager_name = _resolve_crm_manager(
            item,
            client,
            manager_cache,
        )

        if existing_ext:
            return self._update_existing(
                existing_ext,
                mapped,
                item,
                dry_run,
                manager_user_id=manager_user_id,
                manager_name=manager_name,
                is_import_eligible=True,
            )
        else:
            crm_url = f"{client.url}/estate/{crm_id}"
            return self._create_new(
                client,
                crm_id,
                mapped,
                item,
                dry_run,
                crm_url,
                manager_user_id=manager_user_id,
                manager_name=manager_name,
                is_import_eligible=True,
            )

    def _create_new(
        self,
        crm_client,
        crm_id: int,
        mapped: dict,
        raw_item: dict,
        dry_run: bool,
        crm_url: str = "",
        manager_user_id: int | None = None,
        manager_name: str | None = None,
        is_import_eligible: bool = False,
    ) -> str:
        if dry_run:
            self.stdout.write(f"  [DRY RUN] Створю: CRM#{crm_id} — {mapped['title'][:60]}")
            return "created"

        prepared_images = _prepare_images(crm_id, mapped["images"])
        if not prepared_images:
            self.stdout.write(self.style.WARNING(f"  Пропущено CRM#{crm_id}: немає доступного фото"))
            return "skipped"

        with transaction.atomic():
            property_type = _resolve_type(mapped["property_type_name"])
            deal_type = _resolve_deal(mapped["deal_type_name"])
            client = _sync_client(raw_item, crm_client, self.stdout, dry_run)

            property_obj = Property(
                title=mapped["title"],
                description=mapped["description"],
                address=mapped["address"],
                price=mapped["price"],
                area=mapped["area"],
                rooms=mapped["rooms"],
                latitude=mapped["latitude"],
                longitude=mapped["longitude"],
                property_type=property_type,
                deal_type=deal_type,
                price_currency=mapped["price_currency"],
                external_source="realtsoft",
                external_id=str(crm_id),
                client=client,
            )
            property_obj.save()
            listed_at = crm_created_at(raw_item)
            if listed_at and crm_id < getattr(self, "_known_through_id", 0) and listed_at < property_obj.created_at:
                Property.objects.filter(pk=property_obj.pk).update(created_at=listed_at)

            ExternalProperty.objects.create(
                crm_property_id=crm_id,
                property=property_obj,
                crm_url=crm_url,
                crm_manager_user_id=manager_user_id,
                crm_manager_name=manager_name or "",
                is_import_eligible=is_import_eligible,
                raw_data=raw_item,
                sync_status="synced",
                source="realtsoft",
            )

            for idx, webp_content in enumerate(prepared_images):
                PropertyImage.objects.create(
                    property=property_obj,
                    image=webp_content,
                    is_main=idx == 0,
                    sort_order=idx + 1,
                )

        self.stdout.write(f"  Створено: CRM#{crm_id} — {mapped['title'][:60]}")
        return "created"

    def _update_existing(
        self,
        ext: ExternalProperty,
        mapped: dict,
        raw_item: dict,
        dry_run: bool,
        manager_user_id: int | None = None,
        manager_name: str | None = None,
        is_import_eligible: bool = False,
    ) -> str:
        property_obj = ext.property

        changed = False
        manager_changed = (
            ext.crm_manager_user_id != manager_user_id
            or (manager_name is not None and ext.crm_manager_name != manager_name)
        )
        eligibility_changed = ext.is_import_eligible != is_import_eligible
        fields_to_check = {
            "title": mapped["title"],
            "description": mapped["description"],
            "address": mapped["address"],
            "price": mapped["price"],
            "area": mapped["area"],
            "rooms": mapped["rooms"],
            "latitude": mapped["latitude"],
            "longitude": mapped["longitude"],
            "price_currency": mapped["price_currency"],
        }

        for field, new_value in fields_to_check.items():
            current_value = getattr(property_obj, field)
            if current_value != new_value:
                setattr(property_obj, field, new_value)
                changed = True

        new_type = _resolve_type(mapped["property_type_name"])
        if new_type and property_obj.property_type_id != new_type.id:
            property_obj.property_type = new_type
            changed = True

        new_deal = _resolve_deal(mapped["deal_type_name"])
        if new_deal and property_obj.deal_type_id != new_deal.id:
            property_obj.deal_type = new_deal
            changed = True

        if property_obj.external_source != "realtsoft":
            property_obj.external_source = "realtsoft"
            changed = True
        if property_obj.external_id != str(ext.crm_property_id):
            property_obj.external_id = str(ext.crm_property_id)
            changed = True
        if is_import_eligible and property_obj.is_archived:
            property_obj.is_archived = False
            changed = True

        if dry_run:
            if changed or manager_changed or eligibility_changed:
                self.stdout.write(f"  [DRY RUN] Оновлю: CRM#{ext.crm_property_id} — {mapped['title'][:60]}")
                return "updated"
            return "unchanged"

        if changed:
            property_obj.save(keep_coordinates=False)

        ext.raw_data = raw_item
        ext.sync_status = "synced"
        ext.crm_manager_user_id = manager_user_id
        ext.is_import_eligible = is_import_eligible
        if manager_name is not None:
            ext.crm_manager_name = manager_name
        ext.save(
            update_fields=[
                "raw_data",
                "sync_status",
                "crm_manager_user_id",
                "crm_manager_name",
                "is_import_eligible",
                "last_synced",
            ]
        )

        self._sync_images(property_obj, mapped["images"], dry_run=False)

        if changed or manager_changed or eligibility_changed:
            self.stdout.write(f"  Оновлено: CRM#{ext.crm_property_id} — {mapped['title'][:60]}")
            return "updated"

        return "unchanged"

    def _sync_images(self, property_obj: Property, image_urls: list[str], dry_run: bool):
        if dry_run or not image_urls:
            return

        existing_images = set(
            PropertyImage.objects.filter(property=property_obj).values_list("image", flat=True)
        )
        existing_names = {
            image.rsplit("/", 1)[-1]
            for image in existing_images
        }
        crm_id = property_obj.external_id or str(property_obj.id)

        downloaded = 0
        for idx, url in enumerate(image_urls):
            expected_prefixes = (
                f"crm_{crm_id}_{idx}",
                f"crm_{property_obj.id}_{idx}",
            )
            if any(
                name == f"{prefix}.webp" or name.startswith(f"{prefix}_")
                for name in existing_names
                for prefix in expected_prefixes
            ):
                continue

            image_bytes = _download_image(url, timeout=10)
            if not image_bytes:
                continue

            webp_content = _convert_to_webp(image_bytes, f"crm_{crm_id}_{idx}")
            if not webp_content:
                continue

            if webp_content.name in existing_names:
                continue

            is_main = idx == 0
            PropertyImage.objects.create(
                property=property_obj,
                image=webp_content,
                is_main=is_main,
                sort_order=idx + 1,
            )
            existing_names.add(webp_content.name)
            downloaded += 1

        if downloaded:
            self.stdout.write(f"    Завантажено {downloaded} зображень")
