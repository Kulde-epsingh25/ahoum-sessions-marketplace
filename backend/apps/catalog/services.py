"""Catalog business logic: overlap checks (P16), safe edits & cancellation (P6)."""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.bookings.models import Booking, BookingStatus
from apps.jobs.models import OutboxJob
from config.exceptions import AppError

from .models import Session, SessionStatus


def check_creator_overlap(creator, starts_at, ends_at, exclude_id=None) -> Session | None:
    """Detect overlapping published sessions for the same creator (P16)."""
    qs = Session.objects.filter(
        creator=creator,
        status=SessionStatus.PUBLISHED,
        starts_at__lt=ends_at,
        ends_at__gt=starts_at,
    )
    if exclude_id:
        qs = qs.exclude(pk=exclude_id)
    return qs.first()


@transaction.atomic
def create_session_draft(creator, validated_data: dict) -> Session:
    return Session.objects.create(creator=creator, status=SessionStatus.DRAFT, **validated_data)


@transaction.atomic
def update_creator_session(creator, session_id, validated_data: dict) -> Session:
    # Serialize schedule updates per creator to prevent concurrent overlap races (P16).
    User.objects.select_for_update(of=("self",)).get(pk=creator.id)
    session = Session.objects.select_for_update(of=("self",)).filter(pk=session_id, creator=creator).first()
    if not session:
        raise AppError("Session not found.", code="NOT_FOUND", status_code=404)
    if session.status == SessionStatus.CANCELLED:
        raise AppError("Cancelled sessions cannot be edited.", code="SESSION_CANCELLED", status_code=409)

    new_capacity = validated_data.get("capacity", session.capacity)
    if new_capacity < session.seats_taken:
        raise AppError(
            f"Capacity cannot be reduced below current seats taken ({session.seats_taken}).",
            code="CAPACITY_BELOW_BOOKED",
            status_code=409,
        )

    new_starts = validated_data.get("starts_at", session.starts_at)
    new_ends = validated_data.get("ends_at", session.ends_at)
    if session.status == SessionStatus.PUBLISHED:
        clash = check_creator_overlap(creator, new_starts, new_ends, exclude_id=session.id)
        if clash:
            raise AppError(
                f"Overlaps with published session '{clash.title}'.",
                code="SESSION_OVERLAP",
                status_code=409,
            )

    schedule_changed = new_starts != session.starts_at or new_ends != session.ends_at
    for field, val in validated_data.items():
        setattr(session, field, val)
    session.save()

    # P6: flag active bookings if creator rescheduled
    if schedule_changed:
        Booking.objects.filter(
            session=session, status__in=[BookingStatus.HELD, BookingStatus.CONFIRMED]
        ).update(schedule_changed=True)
    return session


@transaction.atomic
def publish_creator_session(creator, session_id) -> Session:
    # Lock the creator row so two concurrent publish calls cannot both pass overlap checks.
    User.objects.select_for_update(of=("self",)).get(pk=creator.id)
    session = Session.objects.select_for_update(of=("self",)).filter(pk=session_id, creator=creator).first()
    if not session:
        raise AppError("Session not found.", code="NOT_FOUND", status_code=404)
    if session.status == SessionStatus.CANCELLED:
        raise AppError("Cancelled sessions cannot be published.", code="SESSION_CANCELLED", status_code=409)
    if session.starts_at <= timezone.now():
        raise AppError("Cannot publish a session in the past.", code="SESSION_IN_PAST", status_code=409)

    clash = check_creator_overlap(creator, session.starts_at, session.ends_at, exclude_id=session.id)
    if clash:
        raise AppError(
            f"Overlaps with published session '{clash.title}'.",
            code="SESSION_OVERLAP",
            status_code=409,
        )
    session.status = SessionStatus.PUBLISHED
    session.save(update_fields=["status", "updated_at"])
    return session


@transaction.atomic
def cancel_creator_session(creator, session_id) -> Session:
    """Cancel session and queue refunds for all paid confirmed bookings (never hard-delete — P6)."""
    session = Session.objects.select_for_update().filter(pk=session_id, creator=creator).first()
    if not session:
        raise AppError("Session not found.", code="NOT_FOUND", status_code=404)
    if session.status == SessionStatus.CANCELLED:
        return session

    from apps.bookings.services import transition_booking
    from apps.notifications.models import Notification

    session.status = SessionStatus.CANCELLED
    active_bookings = list(
        Booking.objects.select_for_update(of=("self",))
        .filter(session=session, status__in=[BookingStatus.HELD, BookingStatus.CONFIRMED])
    )
    for booking in active_bookings:
        if booking.status == BookingStatus.CONFIRMED and booking.price_paise > 0:
            transition_booking(
                booking,
                BookingStatus.REFUND_PENDING,
                reason="creator_cancelled_session",
                clear_hold=True,
            )
            OutboxJob.objects.create(
                kind="process_refund",
                payload={"booking_id": str(booking.id), "owner_id": str(booking.user_id)},
            )
        else:
            transition_booking(
                booking,
                BookingStatus.CANCELLED,
                reason="creator_cancelled_session",
                clear_hold=True,
            )
        Notification.objects.create(
            user_id=booking.user_id,
            kind="session_cancelled",
            title=f"Session cancelled: {session.title}",
            body="The host cancelled this session. Eligible paid bookings will be refunded automatically.",
        )
    session.seats_taken = 0
    session.save(update_fields=["status", "seats_taken", "updated_at"])
    return session
