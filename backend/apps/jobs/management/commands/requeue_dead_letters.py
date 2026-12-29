"""Requeue dead-lettered OutboxJob records after root-cause inspection."""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.jobs.models import OutboxJob


class Command(BaseCommand):
    help = "Reset dead-lettered OutboxJob rows so the worker retries them."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--kind", type=str, default="", help="Only requeue jobs of this kind.")
        parser.add_argument("--dry-run", action="store_true", help="Report count without modifying rows.")

    def handle(self, *args, **options) -> None:
        kind = options["kind"].strip()
        qs = OutboxJob.objects.filter(done_at__isnull=True, dead_lettered_at__isnull=False)
        if kind:
            qs = qs.filter(kind=kind)

        count = qs.count()
        if count == 0:
            self.stdout.write("No dead-lettered jobs match.")
            return
        if options["dry_run"]:
            self.stdout.write(f"Would requeue {count} dead-lettered job(s).")
            return

        updated = qs.update(
            dead_lettered_at=None,
            locked_at=None,
            attempts=0,
            run_at=timezone.now(),
        )
        self.stdout.write(self.style.SUCCESS(f"Requeued {updated} dead-lettered job(s)."))
