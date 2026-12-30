"""Root URL routing with health check and OpenAPI docs."""

from django.contrib import admin
from django.core.cache import cache
from django.db import connection
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(_request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        db_ok = True
    except Exception:
        db_ok = False
    status_code = 200 if db_ok else 503
    return Response(
        {"status": "ok" if db_ok else "degraded", "database": "up" if db_ok else "down"},
        status=status_code,
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def readiness_check(_request):
    """Deep readiness probe checking both PostgreSQL/DB and Redis/cache."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        db_ok = True
    except Exception:
        db_ok = False

    try:
        cache.set("__ready_probe__", "1", timeout=5)
        cache_ok = cache.get("__ready_probe__") == "1"
    except Exception:
        cache_ok = False

    ok = db_ok and cache_ok
    return Response(
        {
            "status": "ready" if ok else "not_ready",
            "database": "up" if db_ok else "down",
            "cache": "up" if cache_ok else "down",
        },
        status=200 if ok else 503,
    )


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health-check"),
    path("api/ready/", readiness_check, name="readiness-check"),
    path("api/schema/", SpectacularAPIView.as_view(), name="openapi-schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="openapi-schema"), name="swagger-ui"),
    path("api/", include("apps.accounts.urls")),
    path("api/", include("apps.catalog.urls")),
    path("api/", include("apps.bookings.urls")),
    path("api/", include("apps.payments.urls")),
    path("api/", include("apps.notifications.urls")),
    path("api/", include("apps.practitioners.urls")),
    path("api/", include("apps.practices.urls")),
    path("api/", include("apps.companion.urls")),
    path("api/", include("apps.growth.urls")),
]
