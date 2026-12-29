"""JWT token issuing and HttpOnly refresh cookie helpers (P10)."""

from __future__ import annotations

from django.conf import settings
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User

REFRESH_COOKIE_NAME = "refresh_token"
REFRESH_COOKIE_PATH = "/api/auth/"


def issue_token_pair(user: User) -> tuple[str, str]:
    """Return (access_token, refresh_token) for a user."""
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    return str(refresh.access_token), str(refresh)


def set_refresh_cookie(response: Response, refresh_token: str) -> None:
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        httponly=True,
        samesite="Lax",
        secure=not settings.DEBUG,
        path=REFRESH_COOKIE_PATH,
    )


def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path=REFRESH_COOKIE_PATH)


def rotate_refresh_token(raw_refresh: str) -> tuple[User, str, str]:
    """Verify, blacklist old refresh token, and return (user, new_access, new_refresh)."""
    try:
        old_token = RefreshToken(raw_refresh)
        user_id = old_token["sub"]
        user = User.objects.get(pk=user_id, is_active=True)
        old_token.blacklist()
    except (TokenError, User.DoesNotExist, KeyError) as exc:
        raise ValueError("Invalid or expired refresh token.") from exc

    access, refresh = issue_token_pair(user)
    return user, access, refresh
