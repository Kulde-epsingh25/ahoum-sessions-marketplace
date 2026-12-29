"""Inspect and safely reprocess failed/pending WebhookEvent inbox records."""

from __future__ import annotations

from django.core.management.base import BaseCommand

from apps.payments.models import WebhookEvent, WebhookStatus
from apps.payments.services import process_webhook_event


class Command(BaseCommand):
    help = "Inspect and reprocess pending/failed WebhookEvent rows."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--dry-run", action="store_true", help="List eligible events without processing.")

    def handle(self, *args, **options) -> None:
        qs = WebhookEvent.objects.filter(
            status__in=[WebhookStatus.PENDING, WebhookStatus.FAILED]
        ).order_by("received_at")
        count = qs.count()
        if count == 0:
            self.stdout.write(self.style.SUCCESS("No pending/failed webhook events."))
            return
        if options["dry_run"]:
            for ev in qs:
                self.stdout.write(f"WEBHOOK {ev.event_id} ({ev.event_type}) status={ev.status} attempts={ev.attempts}")
            return

        ok = 0
        for ev in qs:
            try:
                process_webhook_event(ev.event_id)
                ok += 1
            except Exception as exc:
                self.stderr.write(f"Failed reprocessing {ev.event_id}: {exc}")
        self.stdout.write(self.style.SUCCESS(f"Reprocessed {ok}/{count} webhook event(s)."))
