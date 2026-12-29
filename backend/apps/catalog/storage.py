"""Safe server-proxied MinIO/S3 image uploads with Pillow re-encoding (P12)."""

from __future__ import annotations

import io
import uuid

import boto3
from django.conf import settings
from PIL import Image, UnidentifiedImageError

from config.exceptions import AppError

ALLOWED_FORMATS = {"JPEG": ("image/jpeg", "jpg"), "PNG": ("image/png", "png"), "WEBP": ("image/webp", "webp")}


def validate_and_reencode_image(uploaded_file) -> tuple[bytes, str, str]:
    """Validate size/MIME/bytes and re-encode via Pillow to strip metadata/payloads."""
    if uploaded_file.size > settings.MAX_UPLOAD_BYTES:
        raise AppError("Image exceeds 5 MB limit.", code="FILE_TOO_LARGE", status_code=400)

    raw = uploaded_file.read()
    if len(raw) > settings.MAX_UPLOAD_BYTES:
        raise AppError("Image exceeds 5 MB limit.", code="FILE_TOO_LARGE", status_code=400)

    try:
        with Image.open(io.BytesIO(raw)) as img:
            fmt = (img.format or "").upper()
            if fmt not in ALLOWED_FORMATS:
                raise AppError(
                    "Only JPEG, PNG, and WebP images are allowed.",
                    code="INVALID_IMAGE_TYPE",
                    status_code=400,
                )
            content_type, ext = ALLOWED_FORMATS[fmt]
            img.thumbnail((1600, 1600))
            if fmt == "JPEG" and img.mode in ("RGBA", "P"):
                img = img.convert("RGB")
            buf = io.BytesIO()
            img.save(buf, format=fmt, quality=85 if fmt in ("JPEG", "WEBP") else None)
            return buf.getvalue(), content_type, ext
    except UnidentifiedImageError as exc:
        raise AppError("File is not a valid image.", code="INVALID_IMAGE", status_code=400) from exc


def upload_public_image(prefix: str, uploaded_file) -> str:
    """Upload validated image directly from Django via boto3 (no presigned PUT URLs)."""
    data, content_type, ext = validate_and_reencode_image(uploaded_file)
    key = f"{prefix.strip('/')}/{uuid.uuid4().hex}.{ext}"

    if not settings.S3_ENDPOINT or not settings.S3_ACCESS_KEY or not settings.S3_SECRET_KEY:
        raise AppError(
            "Object storage is not configured in environment.",
            code="STORAGE_NOT_CONFIGURED",
            status_code=503,
        )

    client = boto3.client(
        "s3",
        endpoint_url=settings.S3_ENDPOINT,
        aws_access_key_id=settings.S3_ACCESS_KEY,
        aws_secret_access_key=settings.S3_SECRET_KEY,
    )
    client.put_object(
        Bucket=settings.S3_BUCKET,
        Key=f"public/{key}",
        Body=data,
        ContentType=content_type,
    )
    return key


def public_image_url(key: str) -> str:
    if not key:
        return ""
    return f"{settings.S3_PUBLIC_BASE_URL}/{key.lstrip('/')}"
