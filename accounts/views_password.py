"""«Пароль для входу поштою»: a signed-in visitor sets or changes the password of their own account.

Accounts made through Google have no password, so they could not sign in with email at all.
Here they set one themselves; the site never shows or chooses it for them.
"""
from django.contrib import messages
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.decorators import login_required
from django.contrib.auth.forms import PasswordChangeForm, SetPasswordForm
from django.shortcuts import redirect, render
from django.utils.http import url_has_allowed_host_and_scheme


def _safe_next(request):
    nxt = request.POST.get("next") or request.GET.get("next") or ""
    ok = url_has_allowed_host_and_scheme(nxt, allowed_hosts={request.get_host()}, require_https=request.is_secure())
    return nxt if ok and nxt.startswith("/") else "/"


@login_required(login_url="/?login=1")
def password_view(request):
    user = request.user
    has_password = user.has_usable_password()
    form_class = PasswordChangeForm if has_password else SetPasswordForm
    form = form_class(user, request.POST or None)
    if request.method == "POST" and form.is_valid():
        form.save()
        update_session_auth_hash(request, form.user)  # stay signed in after the change
        messages.success(request, "Пароль збережено. Тепер можна входити і поштою.", extra_tags="account")
        return redirect(_safe_next(request))
    from dominium_backend.views.carpaty_context import landing_urls
    from dominium_backend.views.spa import _build_meta_context

    context = _build_meta_context(request, meta_title="Пароль для входу поштою - DOMINIUM", meta_robots="noindex, nofollow")
    return render(request, "carpaty/account_password.html", {
        **context,
        "carpaty_landings": landing_urls(),
        "form": form,
        "has_password": has_password,
        "next": _safe_next(request),
        "login_name": user.email or user.username,
    })
