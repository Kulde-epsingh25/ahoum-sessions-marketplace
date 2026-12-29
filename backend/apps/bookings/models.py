"""Booking model with price/cutoff snapshots and idempotency/duplicate constraints (P1, P2, P5, P14)."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q


class BookingStatus(models.TextChoices):
    HELD = "held", "Held"
    CONFIRMED = "confirmed", "Confirmed"
    EXPIRED = "expired", "Expired"
    REFUND_PENDING = "refund_pending", "Refund Pending"
    REFUNDED = "refunded", "Refunded"
    CANCELLED = "cancelled", "Cancelled"


ACTIVE_BOOKING_STATUSES = [BookingStatus.HELD, BookingStatus.CONFIRMED]


class Booking(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="bookings"
    )
    session = models.ForeignKey(
        "catalog.Session", on_delete=models.PROTECT, related_name="bookings"
    )
    status = models.CharField(
        max_length=20, choices=BookingStatus.choices, default=BookingStatus.HELD
    )
    hold_expires_at = models.DateTimeField(null=True, blank=True)

    # Snapshot values so later creator edits never change agreed terms (P5, P6)
    price_paise = models.PositiveIntegerField(default=0)
    cutoff_hours = models.PositiveIntegerField(default=24)
    starts_at_booked = models.DateTimeField()
    schedule_changed = models.BooleanField(default=False)

    idempotency_key = models.CharField(max_length=128)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["user", "status"], name="idx_booking_user_status"),
            models.Index(fields=["status", "hold_expires_at"], name="idx_booking_hold_exp"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "idempotency_key"], name="uq_booking_user_idempotency"
            ),
            models.UniqueConstraint(
                fields=["user", "session"],
                condition=Q(status__in=["held", "confirmed"]),
                name="uq_booking_active_user_session",
            ),
        ]

    def __str__(self) -> str:
        return f"Booking {self.id} ({self.status})"


class BookingStatusHistory(models.Model):
    """Append-only audit trail for booking state transitions."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="status_history")
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20)
    reason = models.CharField(max_length=160, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self) -> str:
        return f"{self.booking_id}: {self.from_status or 'NEW'} -> {self.to_status}"


class WaitlistStatus(models.TextChoices):
    WAITING = "waiting", "Waiting"
    NOTIFIED = "notified", "Notified"
    CLAIMED = "claimed", "Claimed"
    CANCELLED = "cancelled", "Cancelled"


class WaitlistEntry(models.Model):
    """User waiting for a freed seat on a full session."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(
        "catalog.Session", on_delete=models.CASCADE, related_name="waitlist_entries"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="waitlist_entries"
    )
    status = models.CharField(
        max_length=16, choices=WaitlistStatus.choices, default=WaitlistStatus.WAITING
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(fields=["session", "user"], name="uq_waitlist_session_user"),
        ]
        indexes = [
            models.Index(fields=["session", "status", "created_at"], name="idx_waitlist_queue"),
        ]

    def __str__(self) -> str:
        return f"Waitlist {self.user_id} -> {self.session_id} ({self.status})"
