"""Reconcile denormalized Session.seats_taken against active Booking counts."""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.bookings.models import ACTIVE_BOOKING_STATUSES, Booking
from apps.catalog.models import Session, SessionStatus


class Command(BaseCommand):
    help = "Detect (and optionally --fix) drift between Session.seats_taken and active bookings."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--fix",
            action="store_true",
            help="Update Session.seats_taken in PostgreSQL/SQLite to match active booking counts.",
        )

    def handle(self, *args, **options) -> None:
        fix = bool(options.get("fix"))
        drifted = 0
        fixed = 0

        for session_id in Session.objects.values_list("id", flat=True):
            with transaction.atomic():
                session = Session.objects.select_for_update(of=("self",)).get(pk=session_id)
                actual = (
                    0
                    if session.status == SessionStatus.CANCELLED
                    else Booking.objects.filter(
                        session=session, status__in=ACTIVE_BOOKING_STATUSES
                    ).count()
                )
                actual = min(actual, session.capacity)
                if session.seats_taken != actual:
                    drifted += 1
                    self.stdout.write(
                        f"DRIFT session={session.id} title={session.title!r} "
                        f"stored={session.seats_taken} actual={actual}"
                    )
                    if fix:
                        session.seats_taken = actual
                        session.save(update_fields=["seats_taken", "updated_at"])
                        fixed += 1

        if drifted == 0:
            self.stdout.write(self.style.SUCCESS("All session seat counters match active bookings."))
        elif fix:
            self.stdout.write(self.style.SUCCESS(f"Fixed {fixed}/{drifted} drifted session counter(s)."))
        else:
            self.stdout.write(
                self.style.WARNING(f"Found {drifted} drifted session counter(s). Re-run with --fix to repair.")
            )
