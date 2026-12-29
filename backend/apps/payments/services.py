"""Payment services: order creation, HMAC verification, webhook dedupe, idempotent refunds (P3, P4)."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging

import razorpay
from django.conf import settings
from django.db import IntegrityError, transaction

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services import confirm_booking
from config.exceptions import AppError

from .models import Payment, PaymentStatus, WebhookEvent

logger = logging.getLogger(__name__)


def _get_razorpay_client() -> razorpay.Client | None:
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        return None
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


def create_payment_order(booking: Booking) -> Payment:
    """Create a Razorpay order outside DB row locks. Gracefully stubs order ID if unconfigured."""
    client = _get_razorpay_client()
    if client:
        order = client.order.create(
            {
                "amount": booking.price_paise,
                "currency": "INR",
                "receipt": str(booking.id),
                "payment_capture": 1,
            }
        )
        order_id = order["id"]
    else:
        # Allows full stack boot & local demo without gateway credentials
        order_id = f"order_dev_{booking.id.hex[:16]}"
        logger.warning("Razorpay keys missing; created stub order_id=%s", order_id)

    return Payment.objects.create(
        booking=booking,
        razorpay_order_id=order_id,
        amount_paise=booking.price_paise,
        currency="INR",
        status=PaymentStatus.CREATED,
    )


def verify_hmac_signature(message: bytes, signature: str, secret: str) -> bool:
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@transaction.atomic
def verify_checkout_payment(
    user,
    booking_id,
    order_id: str,
    payment_id: str,
    signature: str,
) -> Booking:
    payment = (
        Payment.objects.select_related("booking")
        .filter(booking_id=booking_id, booking__user=user, razorpay_order_id=order_id)
        .first()
    )
    if not payment:
        raise AppError("Payment record not found.", code="NOT_FOUND", status_code=404)

    if settings.RAZORPAY_KEY_SECRET:
        msg = f"{order_id}|{payment_id}".encode()
        if not verify_hmac_signature(msg, signature, settings.RAZORPAY_KEY_SECRET):
            raise AppError("Invalid payment signature.", code="INVALID_SIGNATURE", status_code=400)
    elif not settings.ALLOW_DEV_LOGIN:
        raise AppError("Payment gateway not configured.", code="GATEWAY_UNCONFIGURED", status_code=503)

    if payment.status != PaymentStatus.CAPTURED:
        payment.razorpay_payment_id = payment_id
        payment.status = PaymentStatus.CAPTURED
        payment.save(update_fields=["razorpay_payment_id", "status", "updated_at"])

    return confirm_booking(payment.booking_id)


def handle_razorpay_webhook(raw_body: bytes, signature: str, event_id: str) -> str:
    """Verify raw-body HMAC signature, dedupe event_id, and confirm forward-only (P3)."""
    if not event_id:
        raise AppError("Missing x-razorpay-event-id header.", code="VALIDATION_ERROR", status_code=400)
    if not verify_hmac_signature(raw_body, signature, settings.RAZORPAY_WEBHOOK_SECRET):
        raise AppError("Invalid webhook signature.", code="INVALID_SIGNATURE", status_code=400)

    payload = json.loads(raw_body.decode("utf-8"))
    event_type = str(payload.get("event", "unknown"))

    with transaction.atomic():
        try:
            WebhookEvent.objects.create(event_id=event_id, event_type=event_type, payload=payload)
        except IntegrityError:
            logger.info("Duplicate webhook event_id=%s ignored", event_id)
            return "duplicate"

        if event_type in ("payment.captured", "payment.authorized"):
            entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
            order_id = entity.get("order_id")
            payment_id = entity.get("id")
            amount = entity.get("amount")
            payment = Payment.objects.select_for_update().filter(razorpay_order_id=order_id).first()
            if payment and (amount is None or int(amount) == payment.amount_paise):
                if payment.status != PaymentStatus.CAPTURED:
                    payment.razorpay_payment_id = payment_id or payment.razorpay_payment_id
                    payment.status = PaymentStatus.CAPTURED
                    payment.save(update_fields=["razorpay_payment_id", "status", "updated_at"])
                confirm_booking(payment.booking_id)
        elif event_type == "payment.failed":
            entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
            order_id = entity.get("order_id")
            payment = Payment.objects.select_for_update().filter(razorpay_order_id=order_id).first()
            # Late failed event NEVER undoes an already captured payment (P3)
            if payment and payment.status == PaymentStatus.CREATED:
                payment.status = PaymentStatus.FAILED
                payment.save(update_fields=["status", "updated_at"])

    return "processed"


def process_refund_for_booking(booking_id) -> None:
    """Idempotent refund processor run by OutboxJob worker (P4, P5, P20)."""
    booking = Booking.objects.select_related("payment").filter(pk=booking_id).first()
    if not booking or booking.status != BookingStatus.REFUND_PENDING:
        return

    payment = getattr(booking, "payment", None)
    if not payment or not payment.razorpay_payment_id:
        booking.status = BookingStatus.REFUNDED
        booking.save(update_fields=["status", "updated_at"])
        return

    if payment.refund_id or payment.status == PaymentStatus.REFUNDED:
        booking.status = BookingStatus.REFUNDED
        booking.save(update_fields=["status", "updated_at"])
        return

    client = _get_razorpay_client()
    if client:
        # Check existing refunds before retrying so we never double-refund
        existing = client.payment.fetch(payment.razorpay_payment_id)
        if existing.get("amount_refunded", 0) >= payment.amount_paise:
            refund_id = "already_refunded"
        else:
            refund = client.payment.refund(payment.razorpay_payment_id, {"amount": payment.amount_paise})
            refund_id = refund["id"]
    else:
        refund_id = f"rfnd_dev_{booking.id.hex[:12]}"

    with transaction.atomic():
        payment.refund_id = refund_id
        payment.status = PaymentStatus.REFUNDED
        payment.save(update_fields=["refund_id", "status", "updated_at"])
        booking.status = BookingStatus.REFUNDED
        booking.save(update_fields=["status", "updated_at"])
    logger.info("Processed refund %s for booking %s", refund_id, booking.id)
