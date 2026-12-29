"""OutboxJob model with lease recovery (P20, P27, P28)."""

from __future__ import annotations

import uuid

from django.db import models
from django.utils import timezone


class OutboxJob(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=64)  # expire_hold | process_refund | reconcile_order
    payload = models.JSONField(default=dict)
    run_at = models.DateTimeField(default=timezone.now)
    locked_at = models.DateTimeField(null=True, blank=True)
    claim_token = models.UUIDField(null=True, blank=True)
    attempts = models.PositiveIntegerField(default=0)
    done_at = models.DateTimeField(null=True, blank=True)
    dead_lettered_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["done_at", "dead_lettered_at", "run_at"], name="idx_outbox_pending"),
        ]

    def __str__(self) -> str:
        return f"Job {self.kind} ({self.id})"
