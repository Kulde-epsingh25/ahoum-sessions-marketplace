"""Payment services: idempotent order creation, verified capture, webhook dedupe, safe refunds (P3, P4).

Standardized lock order across all state transitions:
  Session -> Booking -> Payment
No external Razorpay HTTP calls are executed while holding database row locks.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging

import razorpay
from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services import confirm_booking
from apps.catalog.models import Session
from config.exceptions import AppError

from .models import Payment, PaymentAttempt, PaymentStatus, WebhookEvent, WebhookStatus

logger = logging.getLogger(__name__)


def _get_razorpay_client() -> razorpay.Client | None:
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        return None
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


def create_payment_order(booking: Booking) -> Payment:
    """Create or retrieve a Razorpay order outside DB row locks (idempotent on booking)."""
    existing = Payment.objects.filter(booking=booking).first()
    if existing:
        return existing

    client = _get_razorpay_client()
    if client:
        order = client.order.create(
            {
                "amount": booking.price_paise,
                "currency": "INR",
                "receipt": f"booking_{booking.id.hex[:24]}",
                "payment_capture": 1,
            }
        )
        order_id = order["id"]
    else:
        # Allows full stack boot & local demo without gateway credentials
        order_id = f"order_dev_{booking.id.hex[:16]}"
        logger.warning("Razorpay keys missing; created stub order_id=%s", order_id)

    try:
        return Payment.objects.create(
            booking=booking,
            razorpay_order_id=order_id,
            amount_paise=booking.price_paise,
            currency="INR",
            status=PaymentStatus.CREATED,
        )
    except IntegrityError:
        # Concurrent request won the race to persist the booking's payment record.
        return Payment.objects.get(booking=booking)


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

    # Lock order: Session -> Booking -> Payment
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
        PaymentAttempt.objects.create(
            payment=payment,
            provider_payment_id=payment_id,
            status=PaymentStatus.CAPTURED,
            signature_verified_at=timezone.now(),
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


def handle_razorpay_webhook(raw_body: bytes, signature: str, event_id: str) -> str:
    """Verify raw-body HMAC signature, dedupe event_id, and transition forward-only (P3).

    Distinguishes payment.authorized (awaiting capture) from payment.captured / order.paid.
    Lock order: Session -> Booking -> Payment.
    """
    if not event_id:
        raise AppError("Missing x-razorpay-event-id header.", code="VALIDATION_ERROR", status_code=400)
    if not verify_hmac_signature(raw_body, signature, settings.RAZORPAY_WEBHOOK_SECRET):
        raise AppError("Invalid webhook signature.", code="INVALID_SIGNATURE", status_code=400)

    payload = json.loads(raw_body.decode("utf-8"))
    event_type = str(payload.get("event", "unknown"))

    payload_hash = hashlib.sha256(raw_body).hexdigest()

    with transaction.atomic():
        try:
            event = WebhookEvent.objects.create(
                event_id=event_id,
                event_type=event_type,
                payload=payload,
                payload_sha256=payload_hash,
                status=WebhookStatus.PENDING,
            )
        except IntegrityError:
            logger.info("Duplicate webhook event_id=%s ignored", event_id)
            return "duplicate"

        if event_type in ("payment.authorized", "payment.captured", "payment.failed"):
            entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
            order_id = entity.get("order_id")
            payment_id = entity.get("id")
        elif event_type == "order.paid":
            entity = payload.get("payload", {}).get("order", {}).get("entity", {})
            order_id = entity.get("id")
            payment_id = payload.get("payload", {}).get("payment", {}).get("entity", {}).get("id")
        else:
            event.status = WebhookStatus.PROCESSED
            event.save(update_fields=["status"])
            return "processed"

        if not order_id:
            event.status = WebhookStatus.PROCESSED
            event.save(update_fields=["status"])
            return "processed"

        # Read IDs first so we can acquire locks in strict Session -> Booking -> Payment order
        ref = (
            Payment.objects.select_related("booking")
            .filter(razorpay_order_id=order_id)
            .first()
        )
        if not ref:
            event.status = WebhookStatus.PROCESSED
            event.save(update_fields=["status"])
            return "processed"

        Session.objects.select_for_update(of=("self",)).get(pk=ref.booking.session_id)
        Booking.objects.select_for_update(of=("self",)).get(pk=ref.booking_id)
        payment = Payment.objects.select_for_update(of=("self",)).get(pk=ref.id)

        if event_type == "payment.authorized":
            # Authorization is NOT proof of capture; record and wait for capture/order.paid.
            if payment.status == PaymentStatus.CREATED and _payment_matches_entity(payment, entity):
                if payment_id:
                    payment.razorpay_payment_id = payment_id
                payment.status = PaymentStatus.AUTHORIZED
                payment.save(update_fields=["razorpay_payment_id", "status", "updated_at"])
                PaymentAttempt.objects.create(
                    payment=payment,
                    provider_payment_id=payment_id or "",
                    status=PaymentStatus.AUTHORIZED,
                    signature_verified_at=timezone.now(),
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
                PaymentAttempt.objects.create(
                    payment=payment,
                    provider_payment_id=payment_id or "",
                    status=PaymentStatus.CAPTURED,
                    signature_verified_at=timezone.now(),
                )
                confirm_booking(payment.booking_id)
        elif event_type == "payment.failed":
            PaymentAttempt.objects.create(
                payment=payment,
                provider_payment_id=payment_id or "",
                status=PaymentStatus.FAILED,
                error_code=str(entity.get("error_code") or ""),
                signature_verified_at=timezone.now(),
            )
            # Late failed event NEVER undoes an authorized, captured, or refunded payment (P3).
            if payment.status == PaymentStatus.CREATED:
                payment.status = PaymentStatus.FAILED
                payment.save(update_fields=["status", "updated_at"])

        event.status = WebhookStatus.PROCESSED
        event.save(update_fields=["status"])

    return "processed"


def process_refund_for_booking(booking_id) -> None:
    """Idempotent refund processor with transactional claim before gateway calls (P4, P5, P20).

    Lock order: Session -> Booking -> Payment.
    """
    session_id = Booking.objects.filter(pk=booking_id).values_list("session_id", flat=True).first()
    if not session_id:
        return

    # 1. Atomically claim the refund so two workers cannot submit duplicate refunds.
    with transaction.atomic():
        Session.objects.select_for_update(of=("self",)).get(pk=session_id)
        booking = Booking.objects.select_for_update(of=("self",)).filter(pk=booking_id).first()
        if not booking or booking.status != BookingStatus.REFUND_PENDING:
            return

        payment = Payment.objects.select_for_update(of=("self",)).filter(booking=booking).first()
        if not payment or not payment.razorpay_payment_id:
            # Never falsely mark a booking REFUNDED without proof of payment/refund.
            logger.warning(
                "Refund deferred for booking %s: missing payment record or gateway payment ID",
                booking.id,
            )
            return

        if payment.refund_id or payment.status == PaymentStatus.REFUNDED:
            booking.status = BookingStatus.REFUNDED
            booking.save(update_fields=["status", "updated_at"])
            return

        if payment.status == PaymentStatus.REFUND_PENDING:
            # Already claimed by another worker; avoid issuing a duplicate refund request.
            logger.info("Refund already claimed for booking %s; skipping duplicate worker", booking.id)
            return

        payment_id = payment.razorpay_payment_id
        amount_paise = payment.amount_paise
        payment.status = PaymentStatus.REFUND_PENDING
        payment.save(update_fields=["status", "updated_at"])

    # 2. Execute external refund check/call OUTSIDE database locks.
    client = _get_razorpay_client()
    if client:
        existing = client.payment.fetch(payment_id)
        if existing.get("amount_refunded", 0) >= amount_paise:
            refund_id = "already_refunded"
        else:
            refund = client.payment.refund(
                payment_id,
                {"amount": amount_paise, "notes": {"booking_id": str(booking_id)}},
            )
            refund_id = refund["id"]
    else:
        refund_id = f"rfnd_dev_{str(booking_id).replace('-', '')[:12]}"

    # 3. Record terminal refund state in strict Session -> Booking -> Payment order.
    with transaction.atomic():
        Session.objects.select_for_update(of=("self",)).get(pk=session_id)
        booking = Booking.objects.select_for_update(of=("self",)).get(pk=booking_id)
        payment = Payment.objects.select_for_update(of=("self",)).get(booking=booking)
        payment.refund_id = refund_id
        payment.status = PaymentStatus.REFUNDED
        payment.save(update_fields=["refund_id", "status", "updated_at"])
        booking.status = BookingStatus.REFUNDED
        booking.save(update_fields=["status", "updated_at"])
    logger.info("Processed refund %s for booking %s", refund_id, booking.id)
