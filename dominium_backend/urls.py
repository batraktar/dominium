from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.contrib.sitemaps.views import sitemap
from django.shortcuts import render
from django.templatetags.static import static as static_url
from django.urls import include, path, re_path
from django.views.generic import RedirectView

from dominium_backend.sitemaps import (
    ArticleSitemap,
    CityLandingSitemap,
    PropertySitemap,
    RegionLandingSitemap,
    StaticViewSitemap,
)
from dominium_backend.views import admin as admin_views
from dominium_backend.views import articles as article_views
from dominium_backend.views import auth as auth_views
from dominium_backend.views.common import build_canonical_uri
from dominium_backend.views import public as public_views
from dominium_backend.views import journey as journey_views
from dominium_backend.views import security as security_views
from dominium_backend.views import seo as seo_views
from dominium_backend.views import indexnow as indexnow_views
from dominium_backend.views import legal as legal_views
from dominium_backend.views import site_data as site_data_views
from dominium_backend.views import spa as spa_views
from channel import bot_views as channel_bot_views
from season import api as season_api
from sfnu import api as sfnu_api

sitemaps = {
    "static": StaticViewSitemap(),
    "properties": PropertySitemap(),
    "regions": RegionLandingSitemap(),
    "cities": CityLandingSitemap(),
    "articles": ArticleSitemap(),
}

urlpatterns = [
    path(
        "favicon.ico",
        RedirectView.as_view(
            url=static_url("carpaty/img/favicon.ico"),
            permanent=True,
        ),
        name="favicon",
    ),
    path("", include("accounts.urls")),
    path("admin/", admin.site.urls),
    path("", public_views.base, name="start_page"),
    path("search/", spa_views.search_spa, name="property_search"),
    path(
        "search/region/<slug:region_slug>/",
        spa_views.search_region_spa,
        name="region_landing",
    ),
    path(
        "search/city/<slug:city_slug>/",
        spa_views.search_city_spa,
        name="city_landing",
    ),
    path("signup/", spa_views.signup_spa, name="landing"),
    path("api/demo/", spa_views.property_api_demo_spa, name="property_api_demo"),
    path("api/admin/", spa_views.property_api_admin_spa, name="property_api_admin"),
    path("articles/", spa_views.article_list_spa, name="article_list"),
    path("articles/<slug:slug>/", spa_views.article_detail_spa, name="article_detail"),
    path("api/articles/", article_views.article_list_api, name="article_list_api"),
    path("api/articles/events/", article_views.article_event, name="article_event"),
    path("api/journey/events/", journey_views.journey_event, name="journey_event"),
    path("api/admin/leads/", include("crm.urls")),
    path("api/admin/deals/", include("crm.deal_urls")),
    path("api/admin/crm/", include("crm.crm_urls")),
    path("crm/", spa_views.crm_spa, name="crm_app"),
    path("api/admin/channel/", include("channel.urls")),
    path("api/admin/snow/", season_api.admin_settings, name="snow_admin"),
    path("api/site/snow/", season_api.public_config, name="snow_config"),
    path("api/admin/sfnu/", sfnu_api.admin_members, name="sfnu_admin"),
    path("api/admin/sfnu/lookup/", sfnu_api.admin_lookup, name="sfnu_lookup"),
    path("api/telegram/webhook/", channel_bot_views.webhook, name="telegram_webhook"),
    path("api/admin/journey/analytics/", journey_views.journey_analytics, name="journey_analytics"),
    path("presentation/<slug:slug>/", journey_views.property_presentation, name="property_presentation"),
    path("presentation/<slug:slug>/download/", journey_views.property_presentation_pdf, name="property_presentation_pdf"),
    path("api/admin/properties/<int:property_id>/presentation/", journey_views.legacy_property_presentation, name="legacy_property_presentation"),
    path(
        "api/articles/<slug:slug>/",
        article_views.article_detail_api,
        name="article_detail_api",
    ),
    path(
        "api/admin/articles/",
        article_views.article_admin_collection,
        name="article_admin_collection",
    ),
    path("api/admin/articles/analytics/", article_views.article_analytics, name="article_analytics"),
    path(
        "api/admin/articles/<int:article_id>/",
        article_views.article_admin_item,
        name="article_admin_item",
    ),
    path("api/admin/articles/import-preview/", article_views.article_import_preview, name="article_import_preview"),
    path("api/admin/articles/import/", article_views.article_import, name="article_import"),
    path("api/admin/articles/<int:article_id>/images/", article_views.article_admin_images, name="article_admin_images"),
    path("api/admin/articles/<int:article_id>/images/order/", article_views.article_admin_images_order, name="article_admin_images_order"),
    path("api/admin/article-images/<int:image_id>/", article_views.article_admin_image_item, name="article_admin_image_item"),
    path(
        "api/admin/search-console/",
        admin_views.search_console_performance,
        name="search_console_performance",
    ),
    path(
        "test/map/interactive/",
        spa_views.interactive_map_test_spa,
        name="interactive_map_test",
    ),
    path(
        "test/map/interactive/data/",
        public_views.interactive_map_test_data,
        name="interactive_map_test_data",
    ),
    path("api/auth/session/", auth_views.auth_session, name="auth_session"),
    path(
        "api/auth/google-config/",
        auth_views.google_identity_config,
        name="google_identity_config",
    ),
    path(
        "api/auth/google/",
        auth_views.google_identity_login,
        name="google_identity_login",
    ),
    path("api/like/<int:property_id>/", auth_views.toggle_like, name="toggle_like_api"),
    path(
        "api/consultation/",
        public_views.consultation_view,
        name="consultation_api",
    ),
    path("api/", include("house.api.urls")),
    path(
        "accounts/google-popup-start/",
        auth_views.google_popup_start,
        name="google_popup_start",
    ),
    path(
        "accounts/google-popup-complete/",
        auth_views.google_popup_complete,
        name="google_popup_complete",
    ),
    # Keep the previous production paths alive while browsers and cached bundles
    # may still reference them; the frontend uses the canonical accounts paths.
    path(
        "auth/google-popup-start/",
        auth_views.google_popup_start,
        name="google_popup_start_legacy",
    ),
    path(
        "auth/popup-complete/",
        auth_views.google_popup_complete,
        name="google_popup_complete_legacy",
    ),
    path("accounts/", include("allauth.urls")),
    path(
        "property/<slug:slug>/",
        spa_views.property_detail_spa,
        name="property_detail",
    ),
    path(
        "properties/<int:property_id>/toggle-featured/",
        admin_views.toggle_featured_homepage,
        name="toggle_featured_homepage",
    ),
    path("consultation/", public_views.consultation_view, name="consultation"),
    path("like/<int:property_id>/", auth_views.toggle_like, name="toggle_like"),
    path("likes/", spa_views.likes_spa, name="liked_properties"),
    path("_csp/report/", security_views.csp_report_view, name="csp_report"),
    path("site-data/obj/<int:pk>.json", site_data_views.site_object, name="site_object"),
    path("site-data/<str:name>.json", site_data_views.site_payload, name="site_payload"),
    path("privacy/", legal_views.privacy_view, name="legal_privacy"),
    path("cookies/", legal_views.cookies_view, name="legal_cookies"),
    path("terms/", legal_views.terms_view, name="legal_terms"),
    path("robots.txt", seo_views.robots_txt, name="robots_txt"),
    re_path(r"^(?P<key>[a-f0-9]{32})\.txt$", indexnow_views.key_file, name="indexnow_key"),
    path("sitemap.xml", sitemap, {"sitemaps": sitemaps}, name="sitemap"),
    path("sitemap-images.xml", seo_views.image_sitemap, name="sitemap_images"),
] + static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
if settings.DEBUG:  # Додаємо підтримку медіафайлів у режимі розробки
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)


def custom_404_view(request, exception):
    context = {
        "meta_title": "Сторінку не знайдено - DOMINIUM",
        "meta_description": "Запитана сторінка не знайдена.",
        "canonical_url": build_canonical_uri(request, request.path),
        "meta_robots": "noindex, nofollow",
        "og_type": "website",
        "og_title": "Сторінку не знайдено - DOMINIUM",
    }
    from dominium_backend.views.site_design import is_carpaty

    if is_carpaty(request):
        # the new design keeps its own look on a dead link; a removed object gets its own words
        context["gone_object"] = request.path.startswith("/property/")
        response = render(request, "carpaty/404.html", context, status=404)
    else:
        response = render(request, "404.html", context, status=404)
    response["X-Robots-Tag"] = context["meta_robots"]
    return response


handler404 = "dominium_backend.urls.custom_404_view"
