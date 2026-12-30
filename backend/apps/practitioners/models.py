"""PractitionerProfile model extending creator accounts with human-guide identity."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models


class PractitionerProfile(models.Model):
    """Public profile metadata for a human practitioner (role=creator).

    is_verified is strictly admin-controlled and read-only in self-service APIs.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="practitioner_profile",
    )
    headline = models.CharField(max_length=140, blank=True)
    bio = models.TextField(blank=True)
    modalities = models.JSONField(default=list, blank=True)
    languages = models.JSONField(default=list, blank=True)
    years_experience = models.PositiveSmallIntegerField(null=True, blank=True)
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_verified", "created_at"]

    def __str__(self) -> str:
        return f"Practitioner {self.user.email} (verified={self.is_verified})"
