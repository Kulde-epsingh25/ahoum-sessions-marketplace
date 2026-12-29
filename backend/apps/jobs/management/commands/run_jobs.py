"""Transactional outbox worker with SKIP LOCKED, lease recovery, and SIGTERM drain (P20, P28)."""

from __future__ import annotations

import logging
import signal
import time
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.bookings.services import expire_stale_holds
from apps.catalog.models import Session
from apps.jobs.models import OutboxJob
from apps.payments.services import process_refund_for_booking

logger = logging.getLogger(__name__)
LEASE_TIMEOUT_SECONDS = 120
MAX_ATTEMPTS = 5


def dispatch_job(job: OutboxJob) -> None:
    if job.kind == "expire_hold":
        sid = job.payload.get("session_id")
        if sid:
            with transaction.atomic():
                session = Session.objects.select_for_update().filter(pk=sid).first()
                if session:
                    expire_stale_holds(session)
    elif job.kind == "process_refund":
        bid = job.payload.get("booking_id")
        if bid:
            process_refund_for_booking(bid)
    else:
        logger.warning("Unknown outbox job kind: %s", job.kind)


def renew_lease(job_id) -> None:
    """Extend a running job's lease timestamp for long-running handlers."""
    OutboxJob.objects.filter(pk=job_id, done_at__isnull=True).update(locked_at=timezone.now())


def run_once(batch_size: int = 10) -> int:
    """Claim and process due jobs (recovers crashed worker leases and dead-letters exhausted jobs)."""
    now = timezone.now()
    stale_cutoff = now - timedelta(seconds=LEASE_TIMEOUT_SECONDS)

    with transaction.atomic():
        # Dead-letter any abandoned job that has exhausted retries
        exhausted = OutboxJob.objects.filter(
            done_at__isnull=True,
            dead_lettered_at__isnull=True,
            locked_at__lt=stale_cutoff,
            attempts__gte=MAX_ATTEMPTS,
        ).update(dead_lettered_at=now, locked_at=None)
        if exhausted:
            logger.error("Dead-lettered %d exhausted outbox job(s)", exhausted)

        # Recover abandoned jobs from crashed workers (P20)
        OutboxJob.objects.filter(
            done_at__isnull=True,
            dead_lettered_at__isnull=True,
            locked_at__lt=stale_cutoff,
            attempts__lt=MAX_ATTEMPTS,
        ).update(locked_at=None)

        jobs = list(
            OutboxJob.objects.select_for_update(skip_locked=True)
            .filter(
                done_at__isnull=True,
                dead_lettered_at__isnull=True,
                locked_at__isnull=True,
                run_at__lte=now,
                attempts__lt=MAX_ATTEMPTS,
            )
            .order_by("run_at")[:batch_size]
        )
        for j in jobs:
            j.locked_at = now
            j.attempts += 1
            j.save(update_fields=["locked_at", "attempts"])

    processed = 0
    for j in jobs:
        try:
            dispatch_job(j)
            j.done_at = timezone.now()
            j.locked_at = None
            j.save(update_fields=["done_at", "locked_at"])
            processed += 1
        except Exception as exc:
            j.last_error = str(exc)
            j.locked_at = None
            if j.attempts >= MAX_ATTEMPTS:
                j.dead_lettered_at = timezone.now()
                j.save(update_fields=["last_error", "locked_at", "dead_lettered_at"])
                logger.error(
                    "Outbox job %s dead-lettered after %d attempts: %s",
                    j.id,
                    j.attempts,
                    exc,
                )
            else:
                backoff = timedelta(seconds=min(300, 10 * (2 ** j.attempts)))
                j.run_at = timezone.now() + backoff
                j.save(update_fields=["last_error", "locked_at", "run_at"])
                logger.exception("Outbox job %s failed (attempt %d)", j.id, j.attempts)
    return processed


class Command(BaseCommand):
    help = "Run the transactional outbox worker loop with graceful SIGTERM shutdown."

    def handle(self, *args, **options) -> None:
        stop = {"flag": False}

        def _handle_stop(_signum, _frame):
            logger.info("Received shutdown signal; finishing current batch.")
            stop["flag"] = True

        signal.signal(signal.SIGTERM, _handle_stop)
        signal.signal(signal.SIGINT, _handle_stop)

        logger.info("Outbox worker started.")
        while not stop["flag"]:
            try:
                count = run_once()
                if count == 0:
                    time.sleep(2.0)
            except Exception:
                logger.exception("Worker loop error")
                time.sleep(5.0)
        logger.info("Outbox worker stopped cleanly.")
