"""Private-by-default personal growth models (goals and reflections)."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models


class GrowthGoal(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="growth_goals"
    )
    title = models.CharField(max_length=160)
    archived = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["archived", "-created_at"]

    def __str__(self) -> str:
        return f"Goal {self.title} ({self.user_id})"


class Reflection(models.Model):
    """Private journal entry — never exposed to practitioners or other users."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reflections"
    )
    prompt = models.CharField(max_length=200, blank=True)
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Reflection {self.id} ({self.user_id})"
