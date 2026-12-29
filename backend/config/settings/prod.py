"""Production settings — refuses to boot with insecure defaults."""

import os

from .base import *  # noqa: F403,F401

DEBUG = os.environ.get("DJANGO_DEBUG", "0") == "1"
if not DEBUG and (
    not SECRET_KEY or SECRET_KEY.startswith("dev-insecure") or SECRET_KEY == "change-me"  # noqa: F405
):
    raise RuntimeError("DJANGO_SECRET_KEY must be set to a strong value when DEBUG=False.")

if not DEBUG and not REDIS_URL:  # noqa: F405
    raise RuntimeError("REDIS_URL must be configured in production for shared rate-limiting and caching.")

ALLOW_DEV_LOGIN = DEBUG and os.environ.get("ALLOW_DEV_LOGIN", "0") == "1"
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
