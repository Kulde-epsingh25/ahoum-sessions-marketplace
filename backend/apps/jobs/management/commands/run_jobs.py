"""Transactional outbox worker with SKIP LOCKED, claim_token ownership, jitter backoff, and SIGTERM drain."""

from __future__ import annotations

import logging
import random
import signal
import time
import uuid
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.bookings.services import expire_stale_holds
from apps.catalog.models import Session
from apps.jobs.models import OutboxJob
from apps.payments.services import process_refund_for_booking, process_webhook_event

logger = logging.getLogger(__name__)
LEASE_TIMEOUT_SECONDS = 120
MAX_ATTEMPTS = 5


def dispatch_job(job: OutboxJob) -> None:
    if job.kind == "expire_hold":
        sid = job.payload.get("session_id")
        if sid:
            with transaction.atomic():
                session = Session.objects.select_for_update(of=("self",)).filter(pk=sid).first()
                if session:
                    expire_stale_holds(session)
    elif job.kind == "process_refund":
        bid = job.payload.get("booking_id")
        if bid:
            process_refund_for_booking(bid)
    elif job.kind == "process_webhook":
        event_id = job.payload.get("event_id")
        if event_id:
            process_webhook_event(event_id)
    else:
        logger.warning("Unknown outbox job kind: %s", job.kind)


def renew_lease(job_id, claim_token) -> bool:
    """Extend a running job's lease ONLY if this worker still owns claim_token."""
    updated = OutboxJob.objects.filter(
        pk=job_id,
        claim_token=claim_token,
        done_at__isnull=True,
    ).update(locked_at=timezone.now())
    return updated == 1


def _backoff_with_jitter(attempts: int) -> timedelta:
    base = min(300, 10 * (2 ** attempts))
    jitter = random.uniform(0.0, max(1.0, base * 0.2))
    return timedelta(seconds=base + jitter)


def run_once(batch_size: int = 10) -> int:
    """Claim and process due jobs with claim_token ownership checks and dead-lettering."""
    now = timezone.now()
    stale_cutoff = now - timedelta(seconds=LEASE_TIMEOUT_SECONDS)

    with transaction.atomic():
        exhausted = OutboxJob.objects.filter(
            done_at__isnull=True,
            dead_lettered_at__isnull=True,
            locked_at__lt=stale_cutoff,
            attempts__gte=MAX_ATTEMPTS,
        ).update(dead_lettered_at=now, locked_at=None, claim_token=None)
        if exhausted:
            logger.error("Dead-lettered %d exhausted outbox job(s)", exhausted)

        OutboxJob.objects.filter(
            done_at__isnull=True,
            dead_lettered_at__isnull=True,
            locked_at__lt=stale_cutoff,
            attempts__lt=MAX_ATTEMPTS,
        ).update(locked_at=None, claim_token=None)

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
        claimed: list[tuple[OutboxJob, uuid.UUID]] = []
        for j in jobs:
            token = uuid.uuid4()
            j.locked_at = now
            j.claim_token = token
            j.attempts += 1
            j.save(update_fields=["locked_at", "claim_token", "attempts"])
            claimed.append((j, token))

    processed = 0
    for j, token in claimed:
        try:
            dispatch_job(j)
            updated = OutboxJob.objects.filter(
                pk=j.id,
                claim_token=token,
                done_at__isnull=True,
            ).update(done_at=timezone.now(), locked_at=None, claim_token=None)
            if updated == 1:
                processed += 1
            else:
                logger.warning("Job %s claim token %s lost before completion", j.id, token)
        except Exception as exc:
            if j.attempts >= MAX_ATTEMPTS:
                OutboxJob.objects.filter(
                    pk=j.id,
                    claim_token=token,
                    done_at__isnull=True,
                ).update(
                    last_error=str(exc),
                    locked_at=None,
                    claim_token=None,
                    dead_lettered_at=timezone.now(),
                )
                logger.error(
                    "Outbox job %s dead-lettered after %d attempts: %s",
                    j.id,
                    j.attempts,
                    exc,
                )
            else:
                OutboxJob.objects.filter(
                    pk=j.id,
                    claim_token=token,
                    done_at__isnull=True,
                ).update(
                    last_error=str(exc),
                    locked_at=None,
                    claim_token=None,
                    run_at=timezone.now() + _backoff_with_jitter(j.attempts),
                )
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
