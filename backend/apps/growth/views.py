"""Owner-only personal growth endpoints: goals, private reflections, and timeline."""

from __future__ import annotations

from rest_framework import permissions, response, status, views

from apps.bookings.models import Booking, BookingStatus
from apps.practices.models import PracticeProgress
from config.exceptions import AppError

from .models import GrowthGoal, Reflection
from .serializers import GrowthGoalSerializer, ReflectionSerializer


class GrowthGoalListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        goals = GrowthGoal.objects.filter(user=request.user)
        return response.Response(GrowthGoalSerializer(goals, many=True).data)

    def post(self, request):
        title = str(request.data.get("title", "")).strip()[:160]
        if not title:
            raise AppError("Goal title is required.", code="VALIDATION_ERROR", status_code=400)
        goal = GrowthGoal.objects.create(user=request.user, title=title)
        return response.Response(GrowthGoalSerializer(goal).data, status=status.HTTP_201_CREATED)


class GrowthGoalDetailView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _get(self, user, goal_id) -> GrowthGoal:
        goal = GrowthGoal.objects.filter(pk=goal_id, user=user).first()
        if not goal:
            raise AppError("Goal not found.", code="NOT_FOUND", status_code=404)
        return goal

    def patch(self, request, goal_id):
        goal = self._get(request.user, goal_id)
        ser = GrowthGoalSerializer(goal, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return response.Response(ser.data)

    def delete(self, request, goal_id):
        self._get(request.user, goal_id).delete()
        return response.Response(status=status.HTTP_204_NO_CONTENT)


class ReflectionListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        items = Reflection.objects.filter(user=request.user)
        return response.Response(ReflectionSerializer(items, many=True).data)

    def post(self, request):
        body = str(request.data.get("body", "")).strip()
        prompt = str(request.data.get("prompt", "")).strip()[:200]
        if not body:
            raise AppError("Reflection text is required.", code="VALIDATION_ERROR", status_code=400)
        if len(body) > 5000:
            raise AppError(
                "Please keep reflections under 5,000 characters.",
                code="VALIDATION_ERROR",
                status_code=400,
            )
        item = Reflection.objects.create(user=request.user, prompt=prompt, body=body)
        return response.Response(ReflectionSerializer(item).data, status=status.HTTP_201_CREATED)


class ReflectionDeleteView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, reflection_id):
        item = Reflection.objects.filter(pk=reflection_id, user=request.user).first()
        if not item:
            raise AppError("Reflection not found.", code="NOT_FOUND", status_code=404)
        item.delete()
        return response.Response(status=status.HTTP_204_NO_CONTENT)


class GrowthTimelineView(views.APIView):
    """Unified chronological history across reflections, practices, and consultations."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        events: list[dict] = []

        for r in Reflection.objects.filter(user=request.user)[:30]:
            events.append(
                {
                    "id": f"reflection-{r.id}",
                    "kind": "reflection",
                    "title": r.prompt or "Personal reflection",
                    "summary": r.body[:180],
                    "occurred_at": r.created_at.isoformat(),
                }
            )

        for p in PracticeProgress.objects.filter(
            user=request.user, last_completed_at__isnull=False
        ).select_related("practice")[:30]:
            events.append(
                {
                    "id": f"practice-{p.id}",
                    "kind": "practice",
                    "title": p.practice.title,
                    "summary": f"Completed {p.completed_count}× · {p.practice.modality.title()}",
                    "occurred_at": p.last_completed_at.isoformat(),
                }
            )

        for b in Booking.objects.filter(
            user=request.user, status=BookingStatus.CONFIRMED
        ).select_related("session")[:30]:
            events.append(
                {
                    "id": f"booking-{b.id}",
                    "kind": "session",
                    "title": b.session.title,
                    "summary": "Confirmed live session",
                    "occurred_at": b.created_at.isoformat(),
                }
            )

        events.sort(key=lambda e: e["occurred_at"], reverse=True)
        return response.Response(events[:50])
