"""Inspect pending/reconciliation-required Payment and RefundOperation records."""

from __future__ import annotations

from django.core.management.base import BaseCommand

from apps.payments.models import OrderCreationState, Payment, RefundOperation, RefundOperationStatus


class Command(BaseCommand):
    help = "Report payments requiring order reconciliation and pending/failed refund operations."

    def handle(self, *args, **options) -> None:
        bad_orders = Payment.objects.filter(
            order_creation_state__in=[
                OrderCreationState.CREATING,
                OrderCreationState.FAILED,
                OrderCreationState.RECONCILIATION_REQUIRED,
            ]
        )
        pending_refunds = RefundOperation.objects.exclude(status=RefundOperationStatus.SUCCEEDED)

        self.stdout.write(f"Payments needing order reconciliation: {bad_orders.count()}")
        for p in bad_orders:
            self.stdout.write(f"  ORDER booking={p.booking_id} state={p.order_creation_state} err={p.creation_error!r}")

        self.stdout.write(f"RefundOperations not succeeded: {pending_refunds.count()}")
        for r in pending_refunds:
            self.stdout.write(
                f"  REFUND op={r.id} booking={r.booking_id} status={r.status} attempts={r.attempts} err={r.last_error!r}"
            )
