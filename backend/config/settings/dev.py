"""Local development settings."""

from .base import *  # noqa: F403,F401

DEBUG = True
ALLOW_DEV_LOGIN = os.environ.get("ALLOW_DEV_LOGIN", "1") == "1"  # noqa: F405
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
