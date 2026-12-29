"""Fast isolated test settings (uses SQLite in-memory when Postgres env is absent)."""

import os

from .base import *  # noqa: F403,F401

DEBUG = True
ALLOW_DEV_LOGIN = True
SECRET_KEY = "test-secret-key-only-for-pytest"
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

if os.environ.get("USE_POSTGRES_TESTS") != "1":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": ":memory:",
        }
    }

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "ahoum-test-cache",
    }
}

# Use generous throttle rates during non-throttle functional tests
REST_FRAMEWORK = {
    **REST_FRAMEWORK,  # noqa: F405
    "DEFAULT_THROTTLE_RATES": {
        "auth": "1000/minute",
        "booking": "1000/minute",
        "upload": "1000/minute",
        "webhook": "1000/minute",
    },
}
