"""Single place for ALL seat and booking state transitions (P1, P2, P4, P5, P6, P14)."""

from __future__ import annotations

import logging
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.catalog.models import Session, SessionStatus
from apps.jobs.models import OutboxJob
from config.exceptions import AppError

from .models import ACTIVE_BOOKING_STATUSES, Booking, BookingStatus, BookingStatusHistory

logger = logging.getLogger(__name__)


def _record_transition(booking: Booking, from_status: str, to_status: str, reason: str = "") -> None:
    if from_status == to_status:
        return
    BookingStatusHistory.objects.create(
        booking=booking,
        from_status=from_status,
        to_status=to_status,
        reason=reason,
    )


def expire_stale_holds(session: Session) -> int:
    """Release expired holds for an ALREADY-LOCKED session. Returns number of freed seats."""
    now = timezone.now()
    stale_qs = Booking.objects.select_for_update(of=("self",)).filter(
        session=session,
        status=BookingStatus.HELD,
        hold_expires_at__lte=now,
    )
    stale_ids = list(stale_qs.values_list("id", flat=True))
    if not stale_ids:
        return 0
    count = Booking.objects.filter(id__in=stale_ids).update(
        status=BookingStatus.EXPIRED, updated_at=now
    )
    session.seats_taken = max(0, session.seats_taken - count)
    session.save(update_fields=["seats_taken", "updated_at"])
    logger.info("Expired %d stale hold(s) for session %s", count, session.id)
    return count


@transaction.atomic
def reserve(user: User, session_id, idempotency_key: str) -> tuple[Booking, bool]:
    """Reserve one seat atomically. Lock order: User -> Session -> Booking.

    Returns (booking, created). Never performs external HTTP calls while holding DB locks.
    """
    if not idempotency_key:
        raise AppError(
            "Idempotency-Key header is required.",
            code="MISSING_IDEMPOTENCY_KEY",
            status_code=400,
        )

    # 1. Check idempotency key FIRST (P2)
    existing_idem = (
        Booking.objects.select_related("session")
        .filter(user=user, idempotency_key=idempotency_key)
        .first()
    )
    if existing_idem:
        if str(existing_idem.session_id) != str(session_id):
            raise AppError(
                "Idempotency-Key already used for a different session.",
                code="IDEMPOTENCY_KEY_REUSED",
                status_code=409,
            )
        return existing_idem, False

    # 2. Lock User row to enforce active-hold cap across concurrent tabs (P14)
    locked_user = User.objects.select_for_update().get(pk=user.id)

    # 3. Lock Session row before checking seats or creating bookings (P1)
    session = Session.objects.select_for_update().filter(pk=session_id).first()
    if not session:
        raise AppError("Session not found.", code="NOT_FOUND", status_code=404)

    expire_stale_holds(session)

    if session.status != SessionStatus.PUBLISHED:
        raise AppError("Session is not open for booking.", code="NOT_BOOKABLE", status_code=409)
    if session.starts_at <= timezone.now():
        raise AppError("Session has already started.", code="SESSION_IN_PAST", status_code=409)
    if session.creator_id == locked_user.id:
        raise AppError("Creators cannot book their own session.", code="OWN_SESSION", status_code=409)

    already_booked = Booking.objects.filter(
        user=locked_user, session=session, status__in=ACTIVE_BOOKING_STATUSES
    ).exists()
    if already_booked:
        raise AppError(
            "You already have an active booking for this session.",
            code="ALREADY_BOOKED",
            status_code=409,
        )

    is_paid = session.price_paise > 0
    if is_paid:
        active_holds = Booking.objects.filter(
            user=locked_user,
            status=BookingStatus.HELD,
            hold_expires_at__gt=timezone.now(),
        ).count()
        if active_holds >= settings.MAX_ACTIVE_HOLDS_PER_USER:
            raise AppError(
                f"Maximum of {settings.MAX_ACTIVE_HOLDS_PER_USER} pending payment holds allowed.",
                code="HOLD_LIMIT_REACHED",
                status_code=429,
            )

    if session.seats_taken >= session.capacity:
        raise AppError("Session is full.", code="SESSION_FULL", status_code=409)

    now = timezone.now()
    hold_until = now + timedelta(minutes=settings.BOOKING_HOLD_MINUTES) if is_paid else None
    try:
        booking = Booking.objects.create(
            user=locked_user,
            session=session,
            status=BookingStatus.HELD if is_paid else BookingStatus.CONFIRMED,
            hold_expires_at=hold_until,
            price_paise=session.price_paise,
            cutoff_hours=session.cancel_cutoff_hours,
            starts_at_booked=session.starts_at,
            idempotency_key=idempotency_key,
        )
    except IntegrityError as exc:
        raise AppError(
            "Duplicate booking request detected.", code="ALREADY_BOOKED", status_code=409
        ) from exc

    session.seats_taken += 1
    session.save(update_fields=["seats_taken", "updated_at"])
    _record_transition(booking, "", booking.status, reason="reserve")

    if is_paid and hold_until:
        OutboxJob.objects.create(
            kind="expire_hold",
            payload={"booking_id": str(booking.id), "session_id": str(session.id), "owner_id": str(locked_user.id)},
            run_at=hold_until,
        )

    logger.info("Reserved booking %s for session %s (status=%s)", booking.id, session.id, booking.status)
    return booking, True


@transaction.atomic
def confirm_booking(booking_id) -> Booking:
    """Forward-only confirmation with standardized lock order: Session -> Booking.

    Never confirms an expired hold merely because its stored status is still HELD.
    On late payment after expiry, reclaims a seat only if capacity remains; otherwise
    transitions to REFUND_PENDING and queues an outbox refund job (P3, P4).
    """
    session_id = Booking.objects.values_list("session_id", flat=True).get(pk=booking_id)
    session = Session.objects.select_for_update(of=("self",)).get(pk=session_id)
    booking = Booking.objects.select_for_update(of=("self",)).get(pk=booking_id)

    if booking.status == BookingStatus.CONFIRMED:
        return booking

    now = timezone.now()
    if booking.status == BookingStatus.HELD:
        if booking.hold_expires_at is not None and booking.hold_expires_at <= now:
            # Hold has expired before worker ran: release stale holds first,
            # then fall through to the safe reclaim-or-refund path below.
            expire_stale_holds(session)
            booking.refresh_from_db()
        else:
            prev = booking.status
            booking.status = BookingStatus.CONFIRMED
            booking.hold_expires_at = None
            booking.save(update_fields=["status", "hold_expires_at", "updated_at"])
            _record_transition(booking, prev, booking.status, reason="payment_captured")
            logger.info("Confirmed held booking %s", booking.id)
            return booking

    if booking.status == BookingStatus.EXPIRED:
        expire_stale_holds(session)
        if session.seats_taken < session.capacity and session.status == SessionStatus.PUBLISHED:
            booking.status = BookingStatus.CONFIRMED
            booking.hold_expires_at = None
            booking.save(update_fields=["status", "hold_expires_at", "updated_at"])
            session.seats_taken += 1
            session.save(update_fields=["seats_taken", "updated_at"])
            _record_transition(booking, BookingStatus.EXPIRED, booking.status, reason="late_payment_reclaimed")
            logger.info("Recovered expired booking %s on late payment", booking.id)
        else:
            booking.status = BookingStatus.REFUND_PENDING
            booking.save(update_fields=["status", "updated_at"])
            _record_transition(booking, BookingStatus.EXPIRED, booking.status, reason="late_payment_full_refund")
            OutboxJob.objects.create(
                kind="process_refund",
                payload={"booking_id": str(booking.id), "owner_id": str(booking.user_id)},
            )
            logger.info("Late payment for full session; queued refund for booking %s", booking.id)
        return booking

    return booking


@transaction.atomic
def cancel_booking(user: User, booking_id) -> Booking:
    """Server-side cancellation & cutoff refund logic (P5, P6)."""
    b_ref = Booking.objects.filter(pk=booking_id, user=user).first()
    if not b_ref:
        raise AppError("Booking not found.", code="NOT_FOUND", status_code=404)

    session = Session.objects.select_for_update().get(pk=b_ref.session_id)
    booking = Booking.objects.select_for_update().get(pk=booking_id)

    if booking.status in (BookingStatus.CANCELLED, BookingStatus.REFUND_PENDING, BookingStatus.REFUNDED):
        return booking
    if booking.status == BookingStatus.EXPIRED:
        raise AppError("Expired booking cannot be cancelled.", code="INVALID_STATE", status_code=409)

    now = timezone.now()
    prev_status = booking.status
    was_holding_seat = booking.status in ACTIVE_BOOKING_STATUSES

    if booking.status == BookingStatus.CONFIRMED and booking.price_paise > 0:
        cutoff_time = booking.starts_at_booked - timedelta(hours=booking.cutoff_hours)
        eligible_for_refund = booking.schedule_changed or (now <= cutoff_time)
        if eligible_for_refund:
            booking.status = BookingStatus.REFUND_PENDING
            OutboxJob.objects.create(
                kind="process_refund",
                payload={"booking_id": str(booking.id), "owner_id": str(booking.user_id)},
            )
        else:
            booking.status = BookingStatus.CANCELLED
    else:
        booking.status = BookingStatus.CANCELLED

    booking.hold_expires_at = None
    booking.save(update_fields=["status", "hold_expires_at", "updated_at"])
    _record_transition(booking, prev_status, booking.status, reason="user_cancelled")

    if was_holding_seat and session.status != SessionStatus.CANCELLED:
        session.seats_taken = max(0, session.seats_taken - 1)
        session.save(update_fields=["seats_taken", "updated_at"])

    logger.info("Cancelled booking %s -> status=%s", booking.id, booking.status)
    return booking
