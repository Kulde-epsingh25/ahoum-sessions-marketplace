"""Serializers for self-guided practices and authenticated user progress."""

from __future__ import annotations

from rest_framework import serializers

from .models import Practice, PracticeProgress


class PracticeSerializer(serializers.ModelSerializer):
    user_saved = serializers.SerializerMethodField()
    user_completed_count = serializers.SerializerMethodField()
    user_last_completed_at = serializers.SerializerMethodField()

    class Meta:
        model = Practice
        fields = [
            "id",
            "slug",
            "title",
            "description",
            "modality",
            "intention",
            "format",
            "duration_minutes",
            "level",
            "instructions",
            "config",
            "user_saved",
            "user_completed_count",
            "user_last_completed_at",
        ]

    def _progress(self, obj: Practice) -> PracticeProgress | None:
        progress_map = self.context.get("progress_map")
        if progress_map is not None:
            return progress_map.get(obj.id)
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return None
        return PracticeProgress.objects.filter(user=request.user, practice=obj).first()

    def get_user_saved(self, obj: Practice) -> bool:
        p = self._progress(obj)
        return bool(p.saved) if p else False

    def get_user_completed_count(self, obj: Practice) -> int:
        p = self._progress(obj)
        return int(p.completed_count) if p else 0

    def get_user_last_completed_at(self, obj: Practice) -> str | None:
        p = self._progress(obj)
        return p.last_completed_at.isoformat() if p and p.last_completed_at else None
