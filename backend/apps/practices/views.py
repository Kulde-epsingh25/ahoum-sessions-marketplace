"""Endpoints for self-guided practices: list, detail, save toggle, and completion."""

from __future__ import annotations

from django.db.models import Q
from django.utils import timezone
from rest_framework import permissions, response, views

from config.exceptions import AppError

from .models import Practice, PracticeProgress
from .serializers import PracticeSerializer


class PracticeListView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        qs = Practice.objects.filter(is_published=True)
        q = str(request.query_params.get("q", "")).strip()
        modality = str(request.query_params.get("modality", "")).strip().lower()
        intention = str(request.query_params.get("intention", "")).strip().lower()

        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(description__icontains=q))
        if modality:
            qs = qs.filter(modality=modality)
        if intention:
            qs = qs.filter(intention=intention)

        items = list(qs)
        progress_map = {}
        if request.user.is_authenticated and items:
            progress_map = {
                p.practice_id: p
                for p in PracticeProgress.objects.filter(user=request.user, practice__in=items)
            }
        ser = PracticeSerializer(
            items, many=True, context={"request": request, "progress_map": progress_map}
        )
        return response.Response(ser.data)


class PracticeDetailView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, slug):
        practice = Practice.objects.filter(slug=slug, is_published=True).first()
        if not practice:
            raise AppError("Practice not found.", code="NOT_FOUND", status_code=404)
        return response.Response(PracticeSerializer(practice, context={"request": request}).data)


class PracticeSaveToggleView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, slug):
        practice = Practice.objects.filter(slug=slug, is_published=True).first()
        if not practice:
            raise AppError("Practice not found.", code="NOT_FOUND", status_code=404)
        progress, _ = PracticeProgress.objects.get_or_create(user=request.user, practice=practice)
        progress.saved = not progress.saved
        progress.save(update_fields=["saved", "updated_at"])
        return response.Response(PracticeSerializer(practice, context={"request": request}).data)


class PracticeCompleteView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, slug):
        practice = Practice.objects.filter(slug=slug, is_published=True).first()
        if not practice:
            raise AppError("Practice not found.", code="NOT_FOUND", status_code=404)
        progress, _ = PracticeProgress.objects.get_or_create(user=request.user, practice=practice)
        progress.completed_count += 1
        progress.last_completed_at = timezone.now()
        progress.save(update_fields=["completed_count", "last_completed_at", "updated_at"])
        return response.Response(PracticeSerializer(practice, context={"request": request}).data)
