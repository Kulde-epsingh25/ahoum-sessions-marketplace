"""Serializers for public practitioner discovery and creator self-profile edits."""

from __future__ import annotations

from django.utils import timezone
from rest_framework import serializers

from apps.accounts.models import User
from apps.catalog.models import Session, SessionStatus
from apps.catalog.serializers import PublicSessionSerializer

from .models import PractitionerProfile


class PractitionerSummarySerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(read_only=True)
    name = serializers.SerializerMethodField()
    avatar_url = serializers.URLField(read_only=True)
    headline = serializers.SerializerMethodField()
    bio = serializers.SerializerMethodField()
    modalities = serializers.SerializerMethodField()
    languages = serializers.SerializerMethodField()
    years_experience = serializers.SerializerMethodField()
    is_verified = serializers.SerializerMethodField()
    upcoming_sessions_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "avatar_url",
            "headline",
            "bio",
            "modalities",
            "languages",
            "years_experience",
            "is_verified",
            "upcoming_sessions_count",
        ]

    def _profile(self, obj: User) -> PractitionerProfile | None:
        return getattr(obj, "practitioner_profile", None)

    def get_name(self, obj: User) -> str:
        return obj.name or obj.email.split("@")[0]

    def get_headline(self, obj: User) -> str:
        profile = self._profile(obj)
        return profile.headline if profile else ""

    def get_bio(self, obj: User) -> str:
        profile = self._profile(obj)
        return profile.bio if profile else ""

    def get_modalities(self, obj: User) -> list[str]:
        profile = self._profile(obj)
        if profile and profile.modalities:
            return list(profile.modalities)
        # Fallback to distinct category names from creator's published sessions
        cats = (
            Session.objects.filter(
                creator=obj,
                status=SessionStatus.PUBLISHED,
                category__isnull=False,
            )
            .values_list("category__name", flat=True)
            .distinct()
        )
        return list(cats)

    def get_languages(self, obj: User) -> list[str]:
        profile = self._profile(obj)
        return list(profile.languages) if profile and profile.languages else []

    def get_years_experience(self, obj: User) -> int | None:
        profile = self._profile(obj)
        return profile.years_experience if profile else None

    def get_is_verified(self, obj: User) -> bool:
        profile = self._profile(obj)
        return bool(profile.is_verified) if profile else False

    def get_upcoming_sessions_count(self, obj: User) -> int:
        if hasattr(obj, "upcoming_sessions_count"):
            return int(obj.upcoming_sessions_count)
        return Session.objects.filter(
            creator=obj,
            status=SessionStatus.PUBLISHED,
            ends_at__gte=timezone.now(),
        ).count()


class PractitionerDetailSerializer(PractitionerSummarySerializer):
    upcoming_sessions = serializers.SerializerMethodField()

    class Meta(PractitionerSummarySerializer.Meta):
        fields = [*PractitionerSummarySerializer.Meta.fields, "upcoming_sessions"]

    def get_upcoming_sessions(self, obj: User):
        sessions = (
            Session.objects.filter(
                creator=obj,
                status=SessionStatus.PUBLISHED,
                ends_at__gte=timezone.now(),
            )
            .select_related("creator", "category")
            .prefetch_related("tags")
            .order_by("starts_at", "id")
        )
        return PublicSessionSerializer(sessions, many=True, context=self.context).data


class MyPractitionerProfileSerializer(serializers.ModelSerializer):
    """Self-service serializer for creators. is_verified is strictly read-only."""

    class Meta:
        model = PractitionerProfile
        fields = [
            "headline",
            "bio",
            "modalities",
            "languages",
            "years_experience",
            "is_verified",
            "updated_at",
        ]
        read_only_fields = ["is_verified", "updated_at"]

    def validate_modalities(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Modalities must be a list of strings.")
        cleaned = [str(v).strip()[:40] for v in value if str(v).strip()]
        return cleaned[:10]

    def validate_languages(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Languages must be a list of strings.")
        cleaned = [str(v).strip()[:40] for v in value if str(v).strip()]
        return cleaned[:8]
