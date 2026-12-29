"""Google OAuth 2.0 / OIDC helpers with state, nonce, PKCE, and strict (provider, sub) lookup (P9)."""

from __future__ import annotations

import base64
import hashlib
import secrets
from urllib.parse import urlencode

import httpx
import jwt
from django.conf import settings
from django.core.cache import cache
from django.db import transaction

from .models import OAuthIdentity, User

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
STATE_TTL_SECONDS = 300


def _pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(48)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest())
        .rstrip(b"=")
        .decode("ascii")
    )
    return verifier, challenge


def build_google_authorization_url() -> tuple[str, str]:
    """Create state/nonce/PKCE, cache briefly in Redis/cache, and return (auth_url, state)."""
    state = secrets.token_urlsafe(24)
    nonce = secrets.token_urlsafe(24)
    verifier, challenge = _pkce_pair()
    cache.set(f"oauth_state:{state}", {"nonce": nonce, "verifier": verifier}, timeout=STATE_TTL_SECONDS)

    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "access_type": "online",
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}", state


def verify_google_id_token(id_token: str, expected_nonce: str) -> dict:
    """Verify Google ID token signature, issuer, audience, expiry, nonce, and email_verified."""
    jwks_client = jwt.PyJWKClient(GOOGLE_JWKS_URL)
    signing_key = jwks_client.get_signing_key_from_jwt(id_token)
    claims = jwt.decode(
        id_token,
        signing_key.key,
        algorithms=["RS256"],
        audience=settings.GOOGLE_CLIENT_ID,
        issuer=["https://accounts.google.com", "accounts.google.com"],
    )
    if claims.get("nonce") != expected_nonce:
        raise ValueError("Invalid OAuth nonce.")
    if not claims.get("email_verified"):
        raise ValueError("Email address must be verified by provider.")
    if not claims.get("sub"):
        raise ValueError("Missing provider subject identifier.")
    return claims


def exchange_google_code(code: str, state: str) -> dict:
    """Validate state, exchange code with PKCE verifier, and verify ID token claims."""
    saved = cache.get(f"oauth_state:{state}")
    cache.delete(f"oauth_state:{state}")
    if not saved:
        raise ValueError("Invalid or expired OAuth state.")

    resp = httpx.post(
        GOOGLE_TOKEN_URL,
        data={
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "code": code,
            "grant_type": "authorization_code",
            "redirect_uri": settings.GOOGLE_REDIRECT_URI,
            "code_verifier": saved["verifier"],
        },
        timeout=10.0,
    )
    resp.raise_for_status()
    token_data = resp.json()
    return verify_google_id_token(token_data["id_token"], expected_nonce=saved["nonce"])


@transaction.atomic
def get_or_create_oauth_user(
    provider: str,
    subject: str,
    email: str,
    name: str = "",
    avatar_url: str = "",
) -> User:
    """Lookup strictly by (provider, subject). Never auto-link a second provider by email (P9)."""
    existing = (
        OAuthIdentity.objects.select_related("user")
        .filter(provider=provider, subject=subject)
        .first()
    )
    if existing:
        return existing.user

    if User.objects.filter(email=email).exists():
        raise ValueError(
            "An account with this email already exists via another sign-in method."
        )

    user = User.objects.create_user(email=email, name=name, avatar_url=avatar_url)
    OAuthIdentity.objects.create(user=user, provider=provider, subject=subject)
    return user
