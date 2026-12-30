"""Self-guided practice library models and per-user progress tracking."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models


class PracticeModality(models.TextChoices):
    BREATHWORK = "breathwork", "Breathwork"
    MEDITATION = "meditation", "Meditation"
    JOURNALING = "journaling", "Journaling"
    REFLECTION = "reflection", "Reflection"


class PracticeIntention(models.TextChoices):
    CALM = "calm", "Find calm"
    FOCUS = "focus", "Build focus"
    REFLECT = "reflect", "Reflect"
    REST = "rest", "Rest & reset"


class PracticeFormat(models.TextChoices):
    INTERACTIVE = "interactive", "Interactive"
    TEXT = "text", "Text guide"


class Practice(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    slug = models.SlugField(max_length=80, unique=True)
    title = models.CharField(max_length=140)
    description = models.TextField()
    modality = models.CharField(max_length=24, choices=PracticeModality.choices)
    intention = models.CharField(max_length=24, choices=PracticeIntention.choices)
    format = models.CharField(
        max_length=24, choices=PracticeFormat.choices, default=PracticeFormat.TEXT
    )
    duration_minutes = models.PositiveSmallIntegerField(default=5)
    level = models.CharField(max_length=24, default="beginner")
    instructions = models.JSONField(default=list, blank=True)
    config = models.JSONField(default=dict, blank=True)
    is_published = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["modality", "duration_minutes", "title"]

    def __str__(self) -> str:
        return f"{self.title} ({self.modality})"


class PracticeProgress(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="practice_progress"
    )
    practice = models.ForeignKey(
        Practice, on_delete=models.CASCADE, related_name="progress_records"
    )
    saved = models.BooleanField(default=False)
    completed_count = models.PositiveIntegerField(default=0)
    last_completed_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "practice"], name="uq_practice_progress_user_practice"
            )
        ]

    def __str__(self) -> str:
        return f"{self.user_id} -> {self.practice.slug} (saved={self.saved}, done={self.completed_count})"
