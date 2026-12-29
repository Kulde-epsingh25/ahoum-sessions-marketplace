"""In-app notification model for booking and schedule events."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models


class Notification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    kind = models.CharField(max_length=48)  # booking_confirmed | booking_cancelled | session_cancelled | waitlist_joined
    title = models.CharField(max_length=160)
    body = models.TextField(blank=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "read_at", "created_at"], name="idx_notif_user_unread"),
        ]

    def __str__(self) -> str:
        return f"Notification({self.user_id}, {self.kind})"
