"""Payment, PaymentAttempt, RefundOperation, and WebhookEvent models (P3, P4)."""

from __future__ import annotations

import uuid

from django.db import models
from django.db.models import Q
from django.utils import timezone


class PaymentStatus(models.TextChoices):
    CREATED = "created", "Created"
    AUTHORIZED = "authorized", "Authorized"
    CAPTURED = "captured", "Captured"
    REFUND_PENDING = "refund_pending", "Refund Pending"
    REFUNDED = "refunded", "Refunded"
    FAILED = "failed", "Failed"


class OrderCreationState(models.TextChoices):
    CREATING = "creating", "Creating"
    READY = "ready", "Ready"
    FAILED = "failed", "Failed"
    RECONCILIATION_REQUIRED = "reconciliation_required", "Reconciliation Required"


class Payment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.OneToOneField(
        "bookings.Booking", on_delete=models.CASCADE, related_name="payment"
    )
    razorpay_order_id = models.CharField(max_length=128, unique=True, null=True, blank=True)
    razorpay_payment_id = models.CharField(max_length=128, unique=True, null=True, blank=True)
    refund_id = models.CharField(max_length=128, blank=True)
    amount_paise = models.PositiveIntegerField()
    currency = models.CharField(max_length=8, default="INR")
    status = models.CharField(
        max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.CREATED
    )
    # Durable logical order-creation state machine
    order_creation_state = models.CharField(
        max_length=32,
        choices=OrderCreationState.choices,
        default=OrderCreationState.READY,
    )
    creation_idempotency_key = models.CharField(max_length=128, unique=True, null=True, blank=True)
    creation_locked_until = models.DateTimeField(null=True, blank=True)
    creation_error = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"Payment {self.razorpay_order_id or self.id} ({self.status})"


class WebhookStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    PROCESSING = "processing", "Processing"
    PROCESSED = "processed", "Processed"
    FAILED = "failed", "Failed"
    DEAD_LETTERED = "dead_lettered", "Dead Lettered"


class WebhookEvent(models.Model):
    """Durable webhook inbox keyed by unique x-razorpay-event-id (P3).

    Receipt (received_at) is strictly separated from execution completion (processed_at).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event_id = models.CharField(max_length=128, unique=True)
    event_type = models.CharField(max_length=64)
    payload = models.JSONField(default=dict)
    payload_sha256 = models.CharField(max_length=64, blank=True)
    status = models.CharField(
        max_length=20, choices=WebhookStatus.choices, default=WebhookStatus.PENDING
    )
    attempts = models.PositiveIntegerField(default=0)
    last_error = models.TextField(blank=True)
    received_at = models.DateTimeField(default=timezone.now)
    locked_until = models.DateTimeField(null=True, blank=True)
    processed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=["status", "locked_until"], name="idx_webhook_status_lock"),
        ]

    def __str__(self) -> str:
        return f"{self.event_type}:{self.event_id} ({self.status})"


class PaymentAttempt(models.Model):
    """Individual provider payment attempt against an order-level Payment record.

    Deduplicated by conditional uniqueness on (payment, provider_payment_id) when non-empty.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    payment = models.ForeignKey(Payment, on_delete=models.CASCADE, related_name="attempts")
    provider_payment_id = models.CharField(max_length=128, blank=True, db_index=True)
    status = models.CharField(max_length=20, choices=PaymentStatus.choices)
    error_code = models.CharField(max_length=64, blank=True)
    signature_verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["payment", "provider_payment_id"],
                condition=~Q(provider_payment_id=""),
                name="uq_payment_provider_attempt",
            ),
        ]

    def __str__(self) -> str:
        return f"Attempt {self.provider_payment_id or self.id} ({self.status})"


class RefundOperationStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    PROCESSING = "processing", "Processing"
    SUCCEEDED = "succeeded", "Succeeded"
    RETRYABLE_FAILURE = "retryable_failure", "Retryable Failure"
    PERMANENT_FAILURE = "permanent_failure", "Permanent Failure"


class RefundOperation(models.Model):
    """Crash-recoverable refund execution record decoupled from Payment.status."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking = models.OneToOneField(
        "bookings.Booking", on_delete=models.CASCADE, related_name="refund_operation"
    )
    payment = models.ForeignKey(
        Payment, on_delete=models.PROTECT, related_name="refund_operations"
    )
    provider_refund_id = models.CharField(max_length=128, blank=True)
    idempotency_key = models.CharField(max_length=128, unique=True)
    amount_paise = models.PositiveIntegerField()
    status = models.CharField(
        max_length=24,
        choices=RefundOperationStatus.choices,
        default=RefundOperationStatus.PENDING,
    )
    attempts = models.PositiveIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=["status", "locked_until"], name="idx_refund_status_lock"),
        ]

    def __str__(self) -> str:
        return f"RefundOperation {self.id} ({self.status})"
