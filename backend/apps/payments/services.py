"""Payment services: recoverable orders, deduplicated attempts, async webhook inbox, crash-safe refunds.

Global lock order across all transactional services:
  User -> Session -> Booking -> Payment -> RefundOperation
No external Razorpay HTTP calls are executed while holding database row locks.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
from datetime import timedelta

import razorpay
from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services import confirm_booking, transition_booking
from apps.catalog.models import Session
from apps.jobs.models import OutboxJob
from config.exceptions import AppError

from .models import (
    OrderCreationState,
    Payment,
    PaymentAttempt,
    PaymentStatus,
    RefundOperation,
    RefundOperationStatus,
    WebhookEvent,
    WebhookStatus,
)

logger = logging.getLogger(__name__)

ORDER_CREATION_LEASE_SECONDS = 60
WEBHOOK_LEASE_SECONDS = 120
REFUND_LEASE_SECONDS = 120
MAX_WEBHOOK_ATTEMPTS = 5
MAX_REFUND_ATTEMPTS = 5

# Rank used to prevent late/out-of-order events from downgrading a PaymentAttempt
_ATTEMPT_RANK: dict[str, int] = {
    PaymentStatus.CREATED: 1,
    PaymentStatus.FAILED: 2,
    PaymentStatus.AUTHORIZED: 3,
    PaymentStatus.CAPTURED: 4,
    PaymentStatus.REFUND_PENDING: 5,
    PaymentStatus.REFUNDED: 6,
}


def _get_razorpay_client() -> razorpay.Client | None:
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        return None
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


def _upsert_payment_attempt(
    payment: Payment,
    provider_payment_id: str,
    target_status: str,
    *,
    error_code: str = "",
    verified_at=None,
) -> PaymentAttempt:
    """Create or advance a PaymentAttempt without duplicating or downgrading status."""
    pid = (provider_payment_id or "").strip()
    if pid:
        attempt, created = PaymentAttempt.objects.get_or_create(
            payment=payment,
            provider_payment_id=pid,
            defaults={
                "status": target_status,
                "error_code": error_code,
                "signature_verified_at": verified_at,
            },
        )
        if not created:
            update_fields: list[str] = []
            if _ATTEMPT_RANK.get(target_status, 0) > _ATTEMPT_RANK.get(attempt.status, 0):
                attempt.status = target_status
                update_fields.append("status")
            if error_code and not attempt.error_code and attempt.status == PaymentStatus.FAILED:
                attempt.error_code = error_code
                update_fields.append("error_code")
            if verified_at and not attempt.signature_verified_at:
                attempt.signature_verified_at = verified_at
                update_fields.append("signature_verified_at")
            if update_fields:
                update_fields.append("updated_at")
                attempt.save(update_fields=update_fields)
        return attempt

    return PaymentAttempt.objects.create(
        payment=payment,
        provider_payment_id="",
        status=target_status,
        error_code=error_code,
        signature_verified_at=verified_at,
    )


def create_payment_order(booking: Booking) -> Payment:
    """Idempotent, lease-protected payment-order creation outside DB row locks."""
    now = timezone.now()
    creation_key = f"order_create:{booking.id}"
    lease_until = now + timedelta(seconds=ORDER_CREATION_LEASE_SECONDS)

    # 1. Atomically claim or inspect the logical Payment record for this booking.
    with transaction.atomic():
        payment = Payment.objects.select_for_update(of=("self",)).filter(booking=booking).first()
        if payment:
            if payment.order_creation_state == OrderCreationState.READY and payment.razorpay_order_id:
                return payment
            if (
                payment.order_creation_state == OrderCreationState.CREATING
                and payment.creation_locked_until
                and payment.creation_locked_until > now
            ):
                raise AppError(
                    "Payment order creation is already in progress. Please retry shortly.",
                    code="ORDER_CREATION_IN_PROGRESS",
                    status_code=409,
                )
            payment.order_creation_state = OrderCreationState.CREATING
            payment.creation_locked_until = lease_until
            payment.save(update_fields=["order_creation_state", "creation_locked_until", "updated_at"])
        else:
            payment = Payment.objects.create(
                booking=booking,
                razorpay_order_id=None,
                amount_paise=booking.price_paise,
                currency="INR",
                status=PaymentStatus.CREATED,
                order_creation_state=OrderCreationState.CREATING,
                creation_idempotency_key=creation_key,
                creation_locked_until=lease_until,
            )

    # 2. Execute external order creation OUTSIDE database locks.
    client = _get_razorpay_client()
    receipt = f"booking_{str(booking.id).replace('-', '')[:24]}"
    try:
        if client:
            order = client.order.create(
                {
                    "amount": booking.price_paise,
                    "currency": "INR",
                    "receipt": receipt,
                    "payment_capture": 1,
                }
            )
            order_id = order["id"]
        else:
            order_id = f"order_dev_{str(booking.id).replace('-', '')[:16]}"
            logger.warning("Razorpay keys missing; created stub order_id=%s", order_id)
    except Exception as exc:
        with transaction.atomic():
            p = Payment.objects.select_for_update(of=("self",)).get(pk=payment.id)
            p.order_creation_state = OrderCreationState.RECONCILIATION_REQUIRED
            p.creation_locked_until = None
            p.creation_error = str(exc)
            p.save(
                update_fields=[
                    "order_creation_state",
                    "creation_locked_until",
                    "creation_error",
                    "updated_at",
                ]
            )
        raise

    # 3. Persist the provider order ID and mark READY.
    with transaction.atomic():
        p = Payment.objects.select_for_update(of=("self",)).get(pk=payment.id)
        p.razorpay_order_id = order_id
        p.order_creation_state = OrderCreationState.READY
        p.creation_locked_until = None
        p.creation_error = ""
        p.save(
            update_fields=[
                "razorpay_order_id",
                "order_creation_state",
                "creation_locked_until",
                "creation_error",
                "updated_at",
            ]
        )
        return p


def verify_hmac_signature(message: bytes, signature: str, secret: str) -> bool:
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_checkout_payment(
    user,
    booking_id,
    order_id: str,
    payment_id: str,
    signature: str,
) -> Booking:
    """Verify checkout HMAC signature AND gateway capture status outside DB locks."""
    payment_ref = (
        Payment.objects.select_related("booking")
        .filter(booking_id=booking_id, booking__user=user, razorpay_order_id=order_id)
        .first()
    )
    if not payment_ref:
        raise AppError("Payment record not found.", code="NOT_FOUND", status_code=404)

    if settings.RAZORPAY_KEY_SECRET:
        msg = f"{order_id}|{payment_id}".encode()
        if not verify_hmac_signature(msg, signature, settings.RAZORPAY_KEY_SECRET):
            raise AppError("Invalid payment signature.", code="INVALID_SIGNATURE", status_code=400)
        client = _get_razorpay_client()
        if client:
            remote = client.payment.fetch(payment_id)
            if remote.get("order_id") != order_id:
                raise AppError("Payment does not match order.", code="PAYMENT_MISMATCH", status_code=400)
            if int(remote.get("amount", -1)) != payment_ref.amount_paise:
                raise AppError("Payment amount mismatch.", code="PAYMENT_MISMATCH", status_code=400)
            if str(remote.get("currency", "")).upper() != payment_ref.currency.upper():
                raise AppError("Payment currency mismatch.", code="PAYMENT_MISMATCH", status_code=400)
            if remote.get("status") != "captured":
                raise AppError(
                    "Payment is not captured yet. Please wait for confirmation.",
                    code="PAYMENT_NOT_CAPTURED",
                    status_code=409,
                )
    elif not settings.ALLOW_DEV_LOGIN:
        raise AppError("Payment gateway not configured.", code="GATEWAY_UNCONFIGURED", status_code=503)

    # Strict lock order: Session -> Booking -> Payment
    with transaction.atomic():
        Session.objects.select_for_update(of=("self",)).get(pk=payment_ref.booking.session_id)
        Booking.objects.select_for_update(of=("self",)).get(pk=payment_ref.booking_id)
        payment = Payment.objects.select_for_update(of=("self",)).get(pk=payment_ref.id)
        if payment.status not in (
            PaymentStatus.CAPTURED,
            PaymentStatus.REFUND_PENDING,
            PaymentStatus.REFUNDED,
        ):
            payment.razorpay_payment_id = payment_id
            payment.status = PaymentStatus.CAPTURED
            payment.save(update_fields=["razorpay_payment_id", "status", "updated_at"])
        _upsert_payment_attempt(
            payment,
            payment_id,
            PaymentStatus.CAPTURED,
            verified_at=timezone.now(),
        )
        return confirm_booking(payment.booking_id)


def _payment_matches_entity(payment: Payment, entity: dict) -> bool:
    amount = entity.get("amount")
    currency = entity.get("currency")
    if amount is not None and int(amount) != payment.amount_paise:
        logger.warning(
            "Webhook amount mismatch for order=%s expected=%s got=%s",
            payment.razorpay_order_id,
            payment.amount_paise,
            amount,
        )
        return False
    if currency is not None and str(currency).upper() != payment.currency.upper():
        logger.warning(
            "Webhook currency mismatch for order=%s expected=%s got=%s",
            payment.razorpay_order_id,
            payment.currency,
            currency,
        )
        return False
    return True


def receive_razorpay_webhook(raw_body: bytes, signature: str, event_id: str) -> str:
    """Durably persist a verified Razorpay webhook receipt and enqueue async processing."""
    if not event_id:
        raise AppError("Missing x-razorpay-event-id header.", code="VALIDATION_ERROR", status_code=400)
    if not verify_hmac_signature(raw_body, signature, settings.RAZORPAY_WEBHOOK_SECRET):
        raise AppError("Invalid webhook signature.", code="INVALID_SIGNATURE", status_code=400)

    payload = json.loads(raw_body.decode("utf-8"))
    event_type = str(payload.get("event", "unknown"))
    payload_hash = hashlib.sha256(raw_body).hexdigest()

    with transaction.atomic():
        try:
            WebhookEvent.objects.create(
                event_id=event_id,
                event_type=event_type,
                payload=payload,
                payload_sha256=payload_hash,
                status=WebhookStatus.PENDING,
                received_at=timezone.now(),
                processed_at=None,
            )
        except IntegrityError:
            logger.info("Duplicate webhook event_id=%s ignored", event_id)
            return "duplicate"

        OutboxJob.objects.create(
            kind="process_webhook",
            payload={"event_id": event_id},
        )
    return "accepted"


def process_webhook_event(event_id: str) -> str:
    """Claim and process a persisted WebhookEvent safely and idempotently."""
    now = timezone.now()
    lease_until = now + timedelta(seconds=WEBHOOK_LEASE_SECONDS)

    with transaction.atomic():
        event = (
            WebhookEvent.objects.select_for_update(of=("self",))
            .filter(event_id=event_id)
            .first()
        )
        if not event:
            return "missing"
        if event.status == WebhookStatus.PROCESSED:
            return "already_processed"
        if (
            event.status == WebhookStatus.PROCESSING
            and event.locked_until
            and event.locked_until > now
        ):
            return "locked"

        event.status = WebhookStatus.PROCESSING
        event.locked_until = lease_until
        event.attempts += 1
        event.save(update_fields=["status", "locked_until", "attempts", "updated_at"])

        payload = event.payload
        event_type = event.event_type

    try:
        with transaction.atomic():
            if event_type in ("payment.authorized", "payment.captured", "payment.failed"):
                entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
                order_id = entity.get("order_id")
                payment_id = entity.get("id")
            elif event_type == "order.paid":
                entity = payload.get("payload", {}).get("order", {}).get("entity", {})
                order_id = entity.get("id")
                payment_id = payload.get("payload", {}).get("payment", {}).get("entity", {}).get("id")
            else:
                WebhookEvent.objects.filter(event_id=event_id).update(
                    status=WebhookStatus.PROCESSED,
                    locked_until=None,
                    processed_at=timezone.now(),
                )
                return "processed"

            if not order_id:
                raise ValueError(f"Webhook event {event_id} missing order_id")

            ref = (
                Payment.objects.select_related("booking")
                .filter(razorpay_order_id=order_id)
                .first()
            )
            if not ref:
                # Leave event retryable rather than silently dropping an uncommitted order's event.
                raise LookupError(f"Payment record not yet found for order_id={order_id}")

            Session.objects.select_for_update(of=("self",)).get(pk=ref.booking.session_id)
            Booking.objects.select_for_update(of=("self",)).get(pk=ref.booking_id)
            payment = Payment.objects.select_for_update(of=("self",)).get(pk=ref.id)

            verified_at = timezone.now()
            if event_type == "payment.authorized":
                if payment.status == PaymentStatus.CREATED and _payment_matches_entity(payment, entity):
                    if payment_id:
                        payment.razorpay_payment_id = payment_id
                    payment.status = PaymentStatus.AUTHORIZED
                    payment.save(update_fields=["razorpay_payment_id", "status", "updated_at"])
                    _upsert_payment_attempt(
                        payment,
                        payment_id or "",
                        PaymentStatus.AUTHORIZED,
                        verified_at=verified_at,
                    )
            elif event_type in ("payment.captured", "order.paid"):
                if _payment_matches_entity(payment, entity):
                    if payment.status not in (
                        PaymentStatus.CAPTURED,
                        PaymentStatus.REFUND_PENDING,
                        PaymentStatus.REFUNDED,
                    ):
                        payment.razorpay_payment_id = payment_id or payment.razorpay_payment_id
                        payment.status = PaymentStatus.CAPTURED
                        payment.save(update_fields=["razorpay_payment_id", "status", "updated_at"])
                    _upsert_payment_attempt(
                        payment,
                        payment_id or "",
                        PaymentStatus.CAPTURED,
                        verified_at=verified_at,
                    )
                    confirm_booking(payment.booking_id)
            elif event_type == "payment.failed":
                _upsert_payment_attempt(
                    payment,
                    payment_id or "",
                    PaymentStatus.FAILED,
                    error_code=str(entity.get("error_code") or ""),
                    verified_at=verified_at,
                )
                if payment.status == PaymentStatus.CREATED:
                    payment.status = PaymentStatus.FAILED
                    payment.save(update_fields=["status", "updated_at"])

            WebhookEvent.objects.filter(event_id=event_id).update(
                status=WebhookStatus.PROCESSED,
                locked_until=None,
                processed_at=timezone.now(),
                last_error="",
            )
        return "processed"
    except Exception as exc:
        with transaction.atomic():
            ev = WebhookEvent.objects.select_for_update(of=("self",)).get(event_id=event_id)
            ev.last_error = str(exc)
            ev.locked_until = None
            ev.status = (
                WebhookStatus.DEAD_LETTERED
                if ev.attempts >= MAX_WEBHOOK_ATTEMPTS
                else WebhookStatus.FAILED
            )
            ev.save(update_fields=["last_error", "locked_until", "status", "updated_at"])
        raise


def handle_razorpay_webhook(raw_body: bytes, signature: str, event_id: str) -> str:
    """Persist verified webhook receipt and process it immediately (for synchronous callers/tests)."""
    receipt = receive_razorpay_webhook(raw_body, signature, event_id)
    if receipt == "duplicate":
        return "duplicate"
    return process_webhook_event(event_id)


def process_refund_for_booking(booking_id) -> None:
    """Crash-recoverable refund processor backed by RefundOperation lease claims.

    Global lock order: Session -> Booking -> Payment -> RefundOperation.
    """
    session_id = Booking.objects.filter(pk=booking_id).values_list("session_id", flat=True).first()
    if not session_id:
        return

    now = timezone.now()
    lease_until = now + timedelta(seconds=REFUND_LEASE_SECONDS)
    idem_key = f"refund:{booking_id}"

    # 1. Atomically create/claim RefundOperation with a recoverable lease.
    with transaction.atomic():
        Session.objects.select_for_update(of=("self",)).get(pk=session_id)
        booking = Booking.objects.select_for_update(of=("self",)).filter(pk=booking_id).first()
        if not booking or booking.status != BookingStatus.REFUND_PENDING:
            return

        payment = Payment.objects.select_for_update(of=("self",)).filter(booking=booking).first()
        if not payment or not payment.razorpay_payment_id:
            logger.warning(
                "Refund deferred for booking %s: missing payment record or gateway payment ID",
                booking.id,
            )
            return

        op, _ = RefundOperation.objects.select_for_update(of=("self",)).get_or_create(
            booking=booking,
            defaults={
                "payment": payment,
                "idempotency_key": idem_key,
                "amount_paise": payment.amount_paise,
                "status": RefundOperationStatus.PENDING,
            },
        )

        if op.status == RefundOperationStatus.SUCCEEDED or payment.status == PaymentStatus.REFUNDED:
            if booking.status == BookingStatus.REFUND_PENDING:
                transition_booking(booking, BookingStatus.REFUNDED, reason="refund_succeeded")
            return

        if op.status == RefundOperationStatus.PERMANENT_FAILURE:
            return

        if (
            op.status == RefundOperationStatus.PROCESSING
            and op.locked_until
            and op.locked_until > now
        ):
            logger.info("RefundOperation %s actively leased; skipping duplicate worker", op.id)
            return

        op.status = RefundOperationStatus.PROCESSING
        op.locked_until = lease_until
        op.attempts += 1
        op.save(update_fields=["status", "locked_until", "attempts", "updated_at"])

        if payment.status != PaymentStatus.REFUND_PENDING:
            payment.status = PaymentStatus.REFUND_PENDING
            payment.save(update_fields=["status", "updated_at"])

        payment_id = payment.razorpay_payment_id
        amount_paise = op.amount_paise
        op_id = op.id

    # 2. Execute external refund check/call OUTSIDE database locks.
    client = _get_razorpay_client()
    try:
        if client:
            existing = client.payment.fetch(payment_id)
            if existing.get("amount_refunded", 0) >= amount_paise:
                refund_id = "already_refunded"
            else:
                refund = client.payment.refund(
                    payment_id,
                    {"amount": amount_paise, "notes": {"booking_id": str(booking_id), "idem_key": idem_key}},
                )
                refund_id = refund["id"]
        else:
            refund_id = f"rfnd_dev_{str(booking_id).replace('-', '')[:12]}"
    except Exception as exc:
        with transaction.atomic():
            op = RefundOperation.objects.select_for_update(of=("self",)).get(pk=op_id)
            op.last_error = str(exc)
            op.locked_until = None
            op.status = (
                RefundOperationStatus.PERMANENT_FAILURE
                if op.attempts >= MAX_REFUND_ATTEMPTS
                else RefundOperationStatus.RETRYABLE_FAILURE
            )
            op.save(update_fields=["last_error", "locked_until", "status", "updated_at"])
        raise

    # 3. Record terminal refund state in strict Session -> Booking -> Payment -> RefundOperation order.
    with transaction.atomic():
        Session.objects.select_for_update(of=("self",)).get(pk=session_id)
        booking = Booking.objects.select_for_update(of=("self",)).get(pk=booking_id)
        payment = Payment.objects.select_for_update(of=("self",)).get(booking=booking)
        op = RefundOperation.objects.select_for_update(of=("self",)).get(pk=op_id)

        op.provider_refund_id = refund_id
        op.status = RefundOperationStatus.SUCCEEDED
        op.locked_until = None
        op.last_error = ""
        op.completed_at = timezone.now()
        op.save(
            update_fields=[
                "provider_refund_id",
                "status",
                "locked_until",
                "last_error",
                "completed_at",
                "updated_at",
            ]
        )

        payment.refund_id = refund_id
        payment.status = PaymentStatus.REFUNDED
        payment.save(update_fields=["refund_id", "status", "updated_at"])
        _upsert_payment_attempt(payment, payment_id, PaymentStatus.REFUNDED)

        transition_booking(booking, BookingStatus.REFUNDED, reason=f"refund_succeeded:{refund_id}")
    logger.info("Processed refund %s for booking %s (op=%s)", refund_id, booking.id, op_id)
