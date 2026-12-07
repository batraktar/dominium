"""The admin tab «Сніг» shows the home page in a frame. Only the preview address
(?snowpreview) may be framed, and only by our own site; every other page stays DENY."""
from functools import wraps


def snow_preview_frame(view):
    @wraps(view)
    def wrapper(request, *args, **kwargs):
        response = view(request, *args, **kwargs)
        if "snowpreview" in request.GET:
            response["X-Frame-Options"] = "SAMEORIGIN"
        return response
    return wrapper
