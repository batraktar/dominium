"""Who is saving right now: the signed-in staff member of the current request, or nobody
(the nightly Realtsoft sync and other commands). The object feed reads it to sign every change."""
from contextvars import ContextVar

_current = ContextVar("crm_actor", default=None)


def current_actor():
    return _current.get()


class ActorMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, "user", None)
        token = _current.set(user if user is not None and user.is_authenticated else None)
        try:
            return self.get_response(request)
        finally:
            _current.reset(token)
