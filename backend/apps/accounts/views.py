"""Auth, profile, and role transition views."""

from __future__ import annotations

import logging

from django.conf import settings
from django.http import HttpResponseRedirect
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog.storage import public_image_url, upload_public_image
from config.exceptions import AppError

from .models import User, UserRole
from .oauth import (
    build_github_authorization_url,
    build_google_authorization_url,
    exchange_github_code,
    exchange_google_code,
    get_or_create_oauth_user,
)
from .serializers import UserProfileSerializer
from .tokens import (
    REFRESH_COOKIE_NAME,
    clear_refresh_cookie,
    issue_token_pair,
    rotate_refresh_token,
    set_refresh_cookie,
)

logger = logging.getLogger(__name__)


def _check_origin(request) -> None:
    """Validate Origin header on cookie-authenticated endpoints (P10)."""
    origin = request.headers.get("Origin")
    if origin and origin.rstrip("/") != settings.APP_ORIGIN and not settings.DEBUG:
        raise AppError("Invalid request origin.", code="INVALID_ORIGIN", status_code=403)


class GoogleStartView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def get(self, request):
        if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
            if "text/html" in request.headers.get("Accept", ""):
                return HttpResponseRedirect(
                    f"{settings.APP_ORIGIN}/auth/done?error=Google+OAuth+is+not+configured+yet."
                )
            return Response(
                {
                    "code": "OAUTH_NOT_CONFIGURED",
                    "detail": "Google OAuth credentials are not configured in environment.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        auth_url, _state = build_google_authorization_url()
        return HttpResponseRedirect(auth_url)


class GitHubStartView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def get(self, request):
        if not settings.GITHUB_CLIENT_ID or not settings.GITHUB_CLIENT_SECRET:
            if "text/html" in request.headers.get("Accept", ""):
                return HttpResponseRedirect(
                    f"{settings.APP_ORIGIN}/auth/done?error=GitHub+OAuth+is+not+configured+yet."
                )
            return Response(
                {
                    "code": "OAUTH_NOT_CONFIGURED",
                    "detail": "GitHub OAuth credentials are not configured in environment.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        auth_url, _state = build_github_authorization_url()
        return HttpResponseRedirect(auth_url)


class GitHubCallbackView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def get(self, request):
        error = request.query_params.get("error")
        if error:
            return HttpResponseRedirect(f"{settings.APP_ORIGIN}/auth/done?error={error}")
        code = request.query_params.get("code")
        state = request.query_params.get("state")
        if not code or not state:
            return HttpResponseRedirect(f"{settings.APP_ORIGIN}/auth/done?error=missing_params")
        try:
            claims = exchange_github_code(code=code, state=state)
            user = get_or_create_oauth_user(
                provider="github",
                subject=claims["sub"],
                email=claims["email"],
                name=claims.get("name", ""),
                avatar_url=claims.get("picture", ""),
            )
        except Exception as exc:
            logger.warning("GitHub OAuth callback failed: %s", type(exc).__name__)
            return HttpResponseRedirect(f"{settings.APP_ORIGIN}/auth/done?error=auth_failed")

        _access, refresh = issue_token_pair(user)
        redirect = HttpResponseRedirect(f"{settings.APP_ORIGIN}/auth/done?ok=1")
        set_refresh_cookie(redirect, refresh)  # type: ignore[arg-type]
        return redirect


class RegisterView(APIView):
    """Email + password sign-up issuing access JWT + HttpOnly refresh cookie."""

    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        name = str(request.data.get("name", "")).strip()
        password = str(request.data.get("password", ""))

        if not email or "@" not in email:
            raise AppError("Please enter a valid email address.", code="VALIDATION_ERROR", status_code=400)
        if len(name) < 2:
            raise AppError("Please enter your full name.", code="VALIDATION_ERROR", status_code=400)
        if len(password) < 8:
            raise AppError("Password must be at least 8 characters.", code="VALIDATION_ERROR", status_code=400)
        if User.objects.filter(email=email).exists():
            raise AppError(
                "An account with this email already exists. Try signing in instead.",
                code="EMAIL_EXISTS",
                status_code=409,
            )

        user = User.objects.create_user(email=email, name=name, password=password)
        access, refresh = issue_token_pair(user)
        resp = Response(
            {"access": access, "user": UserProfileSerializer(user).data},
            status=status.HTTP_201_CREATED,
        )
        set_refresh_cookie(resp, refresh)
        return resp


class EmailLoginView(APIView):
    """Email + password sign-in issuing access JWT + HttpOnly refresh cookie."""

    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        password = str(request.data.get("password", ""))
        if not email or not password:
            raise AppError("Email and password are required.", code="VALIDATION_ERROR", status_code=400)

        user = User.objects.filter(email=email).first()
        if not user or not user.has_usable_password() or not user.check_password(password):
            raise AppError(
                "Invalid email or password.",
                code="INVALID_CREDENTIALS",
                status_code=401,
            )
        access, refresh = issue_token_pair(user)
        resp = Response({"access": access, "user": UserProfileSerializer(user).data})
        set_refresh_cookie(resp, refresh)
        return resp


class GoogleCallbackView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def get(self, request):
        error = request.query_params.get("error")
        if error:
            return HttpResponseRedirect(f"{settings.APP_ORIGIN}/auth/done?error={error}")
        code = request.query_params.get("code")
        state = request.query_params.get("state")
        if not code or not state:
            return HttpResponseRedirect(f"{settings.APP_ORIGIN}/auth/done?error=missing_params")
        try:
            claims = exchange_google_code(code=code, state=state)
            user = get_or_create_oauth_user(
                provider="google",
                subject=claims["sub"],
                email=claims["email"],
                name=claims.get("name", ""),
                avatar_url=claims.get("picture", ""),
            )
        except Exception as exc:
            logger.warning("OAuth callback failed: %s", type(exc).__name__)
            return HttpResponseRedirect(f"{settings.APP_ORIGIN}/auth/done?error=auth_failed")

        _access, refresh = issue_token_pair(user)
        redirect = HttpResponseRedirect(f"{settings.APP_ORIGIN}/auth/done?ok=1")
        set_refresh_cookie(redirect, refresh)  # type: ignore[arg-type]
        return redirect


class RefreshView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        _check_origin(request)
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE_NAME)
        if not raw_refresh:
            raise AppError("Missing refresh cookie.", code="NO_REFRESH_COOKIE", status_code=401)
        try:
            user, access, new_refresh = rotate_refresh_token(raw_refresh)
        except ValueError as exc:
            resp = Response({"code": "INVALID_REFRESH", "detail": str(exc)}, status=401)
            clear_refresh_cookie(resp)
            return resp

        resp = Response({"access": access, "user": UserProfileSerializer(user).data})
        set_refresh_cookie(resp, new_refresh)
        return resp


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        _check_origin(request)
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE_NAME)
        if raw_refresh:
            try:
                from rest_framework_simplejwt.tokens import RefreshToken

                RefreshToken(raw_refresh).blacklist()
            except Exception:
                pass
        resp = Response(status=status.HTTP_204_NO_CONTENT)
        clear_refresh_cookie(resp)
        return resp


class DevLoginView(APIView):
    """Explicit dev-only sign-in shortcut when ALLOW_DEV_LOGIN=1 (disabled in production)."""

    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        if not settings.ALLOW_DEV_LOGIN:
            raise AppError("Not found.", code="NOT_FOUND", status_code=404)
        email = str(request.data.get("email", "")).strip().lower()
        name = str(request.data.get("name", "Demo User")).strip()
        if not email or "@" not in email:
            raise AppError("Valid email required.", code="VALIDATION_ERROR", status_code=400)
        user = get_or_create_oauth_user(
            provider="dev",
            subject=email,
            email=email,
            name=name,
        )
        access, refresh = issue_token_pair(user)
        resp = Response({"access": access, "user": UserProfileSerializer(user).data})
        set_refresh_cookie(resp, refresh)
        return resp


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserProfileSerializer(request.user).data)

    def patch(self, request):
        serializer = UserProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class BecomeCreatorView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if user.role != UserRole.CREATOR:
            user.role = UserRole.CREATOR
            user.save(update_fields=["role", "updated_at"])
        access, refresh = issue_token_pair(user)
        resp = Response({"access": access, "user": UserProfileSerializer(user).data})
        set_refresh_cookie(resp, refresh)
        return resp


class AvatarUploadView(APIView):
    """Upload a validated user profile avatar directly to MinIO/S3."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "upload"

    def post(self, request):
        file_obj = request.FILES.get("avatar") or request.FILES.get("image")
        if not file_obj:
            raise AppError("Missing 'avatar' image file.", code="VALIDATION_ERROR", status_code=400)
        key = upload_public_image("avatars", file_obj)
        user = request.user
        user.avatar_url = public_image_url(key)
        user.save(update_fields=["avatar_url", "updated_at"])
        return Response(UserProfileSerializer(user).data)
