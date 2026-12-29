"""Public catalog & creator session management views."""

from __future__ import annotations

from django.db.models import Q
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsCreator
from apps.bookings.models import Booking, BookingStatus
from apps.bookings.serializers import CreatorBookingRowSerializer
from config.exceptions import AppError

from .models import Session, SessionStatus
from .serializers import CreatorSessionSerializer, PublicSessionSerializer
from .services import (
    cancel_creator_session,
    create_session_draft,
    publish_creator_session,
    update_creator_session,
)
from .storage import upload_public_image


class PublicSessionListView(generics.ListAPIView):
    """Public searchable catalog with stable (starts_at, id) ordering (P22)."""

    permission_classes = [AllowAny]
    serializer_class = PublicSessionSerializer

    def get_queryset(self):
        qs = (
            Session.objects.select_related("creator")
            .filter(status=SessionStatus.PUBLISHED)
            .order_by("starts_at", "id")
        )
        q = self.request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(description__icontains=q))
        return qs


class PublicSessionDetailView(APIView):
    """Public session detail. Reveals meeting_link ONLY to owner or confirmed booker (P15)."""

    permission_classes = [AllowAny]

    def get(self, request, session_id):
        session = (
            Session.objects.select_related("creator")
            .filter(pk=session_id, status__in=[SessionStatus.PUBLISHED, SessionStatus.CANCELLED])
            .first()
        )
        if not session:
            # Allow creator to preview their own draft
            if request.user.is_authenticated:
                session = Session.objects.select_related("creator").filter(
                    pk=session_id, creator=request.user
                ).first()
            if not session:
                raise AppError("Session not found.", code="NOT_FOUND", status_code=404)

        data = dict(PublicSessionSerializer(session).data)
        can_view_link = False
        user_booking = None
        if request.user.is_authenticated:
            if session.creator_id == request.user.id:
                can_view_link = True
            user_booking = (
                Booking.objects.filter(
                    session=session,
                    user=request.user,
                    status__in=[BookingStatus.HELD, BookingStatus.CONFIRMED],
                )
                .order_by("-created_at")
                .first()
            )
            if user_booking and user_booking.status == BookingStatus.CONFIRMED:
                can_view_link = True

        if can_view_link:
            data["meeting_link"] = session.meeting_link
        data["user_booking_id"] = str(user_booking.id) if user_booking else None
        data["user_booking_status"] = user_booking.status if user_booking else None
        return Response(data)


class CreatorSessionListCreateView(APIView):
    permission_classes = [IsCreator]

    def get(self, request):
        sessions = Session.objects.filter(creator=request.user).order_by("-created_at", "id")
        return Response(CreatorSessionSerializer(sessions, many=True).data)

    def post(self, request):
        serializer = CreatorSessionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        session = create_session_draft(request.user, serializer.validated_data)
        return Response(CreatorSessionSerializer(session).data, status=status.HTTP_201_CREATED)


class CreatorSessionDetailView(APIView):
    permission_classes = [IsCreator]

    def patch(self, request, session_id):
        existing = Session.objects.filter(pk=session_id, creator=request.user).first()
        if not existing:
            raise AppError("Session not found.", code="NOT_FOUND", status_code=404)
        serializer = CreatorSessionSerializer(existing, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = update_creator_session(request.user, session_id, serializer.validated_data)
        return Response(CreatorSessionSerializer(updated).data)


class CreatorPublishView(APIView):
    permission_classes = [IsCreator]

    def post(self, request, session_id):
        session = publish_creator_session(request.user, session_id)
        return Response(CreatorSessionSerializer(session).data)


class CreatorCancelView(APIView):
    permission_classes = [IsCreator]

    def post(self, request, session_id):
        session = cancel_creator_session(request.user, session_id)
        return Response(CreatorSessionSerializer(session).data)


class CreatorImageUploadView(APIView):
    permission_classes = [IsCreator]
    throttle_scope = "upload"

    def post(self, request, session_id):
        session = Session.objects.filter(pk=session_id, creator=request.user).first()
        if not session:
            raise AppError("Session not found.", code="NOT_FOUND", status_code=404)
        file_obj = request.FILES.get("image")
        if not file_obj:
            raise AppError("Missing 'image' file.", code="VALIDATION_ERROR", status_code=400)
        key = upload_public_image("sessions", file_obj)
        session.image_key = key
        session.save(update_fields=["image_key", "updated_at"])
        return Response(CreatorSessionSerializer(session).data)


class CreatorSessionBookingsView(APIView):
    permission_classes = [IsCreator]

    def get(self, request, session_id):
        session = Session.objects.filter(pk=session_id, creator=request.user).first()
        if not session:
            raise AppError("Session not found.", code="NOT_FOUND", status_code=404)
        bookings = (
            Booking.objects.filter(session=session)
            .select_related("user")
            .order_by("-created_at")
        )
        return Response(CreatorBookingRowSerializer(bookings, many=True).data)
