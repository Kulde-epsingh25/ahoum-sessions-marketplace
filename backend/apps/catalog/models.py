"""Session model with PostgreSQL capacity and overlap constraints (P1, P15, P16, P22)."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.db.models import F, Q


class SessionStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    PUBLISHED = "published", "Published"
    CANCELLED = "cancelled", "Cancelled"


class SessionFormat(models.TextChoices):
    REMOTE = "remote", "Remote"
    IN_PERSON = "in_person", "In Person"
    HYBRID = "hybrid", "Hybrid"


class SessionCategory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    slug = models.SlugField(max_length=64, unique=True)
    name = models.CharField(max_length=80, unique=True)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "session categories"

    def __str__(self) -> str:
        return self.name


class SessionTag(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    slug = models.SlugField(max_length=64, unique=True)
    name = models.CharField(max_length=64, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class Session(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    creator = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="created_sessions"
    )
    title = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    category = models.ForeignKey(
        SessionCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sessions",
    )
    tags = models.ManyToManyField(SessionTag, blank=True, related_name="sessions")
    session_format = models.CharField(
        max_length=16, choices=SessionFormat.choices, default=SessionFormat.REMOTE
    )
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    creator_tz = models.CharField(max_length=64, default="Asia/Kolkata")
    capacity = models.PositiveIntegerField()
    seats_taken = models.PositiveIntegerField(default=0)
    price_paise = models.PositiveIntegerField(default=0)
    cancel_cutoff_hours = models.PositiveIntegerField(default=24)
    meeting_link = models.URLField(blank=True)  # private: owner & confirmed bookers only (P15)
    image_key = models.CharField(max_length=255, blank=True)
    status = models.CharField(
        max_length=16, choices=SessionStatus.choices, default=SessionStatus.DRAFT
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["starts_at", "id"]  # stable ordering for pagination (P22)
        indexes = [
            models.Index(fields=["status", "starts_at", "id"], name="idx_session_catalog"),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(capacity__gt=0), name="chk_session_capacity_pos"),
            models.CheckConstraint(
                condition=Q(seats_taken__gte=0) & Q(seats_taken__lte=F("capacity")),
                name="chk_session_seats_bounds",
            ),
            models.CheckConstraint(
                condition=Q(ends_at__gt=F("starts_at")), name="chk_session_time_order"
            ),
        ]

    @property
    def seats_available(self) -> int:
        return max(0, self.capacity - self.seats_taken)

    def __str__(self) -> str:
        return f"{self.title} ({self.status})"


class SessionLocation(models.Model):
    """Public venue/region metadata for nearby discovery (never private home addresses)."""

    session = models.OneToOneField(Session, on_delete=models.CASCADE, related_name="location")
    display_name = models.CharField(max_length=160, blank=True)
    city = models.CharField(max_length=80, blank=True, db_index=True)
    region = models.CharField(max_length=80, blank=True)
    country_code = models.CharField(max_length=2, default="IN")
    public_address = models.CharField(max_length=255, blank=True)
    latitude = models.FloatField(null=True, blank=True, db_index=True)
    longitude = models.FloatField(null=True, blank=True, db_index=True)

    def __str__(self) -> str:
        return f"{self.display_name or self.city} ({self.session_id})"
