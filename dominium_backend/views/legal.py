"""Legal pages of the Carpaty site: privacy policy, cookie policy and terms of use."""
from django.conf import settings
from django.shortcuts import render

PAGES = {
    "privacy": ("carpaty/legal/privacy.html", "Політика конфіденційності - DOMINIUM",
                "Які дані збирає сайт DOMINIUM, навіщо, скільки зберігає і як їх видалити."),
    "cookies": ("carpaty/legal/cookies.html", "Політика кукі - DOMINIUM",
                "Які кукі та сховища браузера використовує сайт DOMINIUM і як змінити свій вибір."),
    "terms": ("carpaty/legal/terms.html", "Умови користування - DOMINIUM",
              "Умови користування сайтом агенції нерухомості DOMINIUM."),
}


def _page(request, key):
    from dominium_backend.views.carpaty_context import landing_urls
    from dominium_backend.views.spa import _build_meta_context

    template, title, description = PAGES[key]
    context = _build_meta_context(request, meta_title=title, meta_description=description)
    return render(request, template, {
        **context,
        "meta_description": description,
        "carpaty_landings": landing_urls(),
        "operator": settings.SITE_OPERATOR,
        "updated": settings.LEGAL_UPDATED,
    })


def privacy_view(request):
    return _page(request, "privacy")


def cookies_view(request):
    return _page(request, "cookies")


def terms_view(request):
    return _page(request, "terms")
