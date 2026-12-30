"""Public practitioner discovery and creator self-profile endpoints."""

from __future__ import annotations

from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import permissions, response, views

from apps.accounts.models import User, UserRole
from apps.accounts.permissions import IsCreator
from apps.catalog.models import SessionStatus
from config.exceptions import AppError

from .models import PractitionerProfile
from .serializers import (
    MyPractitionerProfileSerializer,
    PractitionerDetailSerializer,
    PractitionerSummarySerializer,
)


def _public_practitioners_qs():
    now = timezone.now()
    return (
        User.objects.filter(role=UserRole.CREATOR, is_active=True)
        .filter(
            Q(practitioner_profile__isnull=False)
            | Q(created_sessions__status=SessionStatus.PUBLISHED)
        )
        .select_related("practitioner_profile")
        .annotate(
            upcoming_sessions_count=Count(
                "created_sessions",
                filter=Q(
                    created_sessions__status=SessionStatus.PUBLISHED,
                    created_sessions__ends_at__gte=now,
                ),
                distinct=True,
            )
        )
        .distinct()
        .order_by("-upcoming_sessions_count", "name", "id")
    )


class PractitionerListView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        q = str(request.query_params.get("q", "")).strip().lower()
        modality = str(request.query_params.get("modality", "")).strip().lower()
        language = str(request.query_params.get("language", "")).strip().lower()

        users = list(_public_practitioners_qs())
        serialized = PractitionerSummarySerializer(users, many=True).data

        filtered = []
        for item in serialized:
            if q:
                haystack = " ".join(
                    [
                        item["name"],
                        item["headline"],
                        item["bio"],
                        " ".join(item["modalities"]),
                    ]
                ).lower()
                if q not in haystack:
                    continue
            if modality:
                if not any(m.lower() == modality for m in item["modalities"]):
                    continue
            if language:
                if not any(lang.lower() == language for lang in item["languages"]):
                    continue
            filtered.append(item)

        return response.Response(filtered)


class PractitionerDetailView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, user_id):
        user = _public_practitioners_qs().filter(pk=user_id).first()
        if not user:
            raise AppError("Practitioner not found.", code="NOT_FOUND", status_code=404)
        return response.Response(PractitionerDetailSerializer(user, context={"request": request}).data)


class MyPractitionerProfileView(views.APIView):
    permission_classes = [permissions.IsAuthenticated, IsCreator]

    def _get_or_create(self, user: User) -> PractitionerProfile:
        profile, _ = PractitionerProfile.objects.get_or_create(user=user)
        return profile

    def get(self, request):
        profile = self._get_or_create(request.user)
        return response.Response(MyPractitionerProfileSerializer(profile).data)

    def put(self, request):
        profile = self._get_or_create(request.user)
        ser = MyPractitionerProfileSerializer(profile, data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save()
        return response.Response(ser.data)

    def patch(self, request):
        profile = self._get_or_create(request.user)
        ser = MyPractitionerProfileSerializer(profile, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return response.Response(ser.data)
