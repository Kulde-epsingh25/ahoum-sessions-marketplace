"""Public catalog & creator session management views."""

from __future__ import annotations

from django.db.models import F
from django.utils.dateparse import parse_datetime
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsCreator
from apps.bookings.models import Booking, BookingStatus
from apps.bookings.serializers import CreatorBookingRowSerializer
from config.exceptions import AppError

from .models import Session, SessionCategory, SessionStatus
from .recommendations import filter_nearby_sessions, get_similar_sessions
from .search import search_published_sessions
from .serializers import (
    CreatorSessionSerializer,
    PublicSessionSerializer,
    SessionCategorySerializer,
)
from .services import (
    cancel_creator_session,
    create_session_draft,
    publish_creator_session,
    update_creator_session,
)
from .storage import upload_public_image


class PublicCategoryListView(generics.ListAPIView):
    """Public list of session categories for discovery chips."""

    permission_classes = [AllowAny]
    serializer_class = SessionCategorySerializer
    pagination_class = None
    queryset = SessionCategory.objects.all()


class PublicSessionListView(generics.ListAPIView):
    """Public searchable & filterable catalog with stable (starts_at, id) ordering (P22)."""

    permission_classes = [AllowAny]
    serializer_class = PublicSessionSerializer

    def get_queryset(self):
        qs = (
            Session.objects.select_related("creator", "category", "location")
            .prefetch_related("tags")
            .filter(status=SessionStatus.PUBLISHED)
            .order_by("starts_at", "id")
        )
        params = self.request.query_params
        category = params.get("category", "").strip()
        if category:
            qs = qs.filter(category__slug=category)

        tag = params.get("tag", "").strip()
        if tag:
            qs = qs.filter(tags__slug=tag)

        fmt = params.get("format", "").strip()
        if fmt:
            qs = qs.filter(session_format=fmt)

        if params.get("free") in ("1", "true", "True"):
            qs = qs.filter(price_paise=0)

        max_price = params.get("max_price_paise")
        if max_price is not None and max_price.isdigit():
            qs = qs.filter(price_paise__lte=int(max_price))

        if params.get("available") in ("1", "true", "True"):
            qs = qs.filter(seats_taken__lt=F("capacity"))

        starts_after = parse_datetime(params.get("starts_after", "")) if params.get("starts_after") else None
        if starts_after:
            qs = qs.filter(starts_at__gte=starts_after)

        starts_before = parse_datetime(params.get("starts_before", "")) if params.get("starts_before") else None
        if starts_before:
            qs = qs.filter(starts_at__lte=starts_before)

        lat_s, lng_s = params.get("lat"), params.get("lng")
        if lat_s and lng_s:
            try:
                lat, lng = float(lat_s), float(lng_s)
                radius_km = min(200.0, max(0.5, float(params.get("radius_km", "25"))))
                nearby_ids = [s.id for s, _ in filter_nearby_sessions(qs, lat, lng, radius_km)]
                qs = qs.filter(id__in=nearby_ids)
            except ValueError:
                pass

        q = params.get("q", "").strip()
        if q:
            qs = search_published_sessions(qs, q)
        return qs.distinct()


class SimilarSessionsView(APIView):
    """Weighted content-based similar-session recommendations."""

    permission_classes = [AllowAny]

    def get(self, request, session_id):
        target = (
            Session.objects.select_related("category")
            .prefetch_related("tags")
            .filter(pk=session_id, status=SessionStatus.PUBLISHED)
            .first()
        )
        if not target:
            raise AppError("Session not found.", code="NOT_FOUND", status_code=404)
        candidates = (
            Session.objects.select_related("creator", "category", "location")
            .prefetch_related("tags")
            .filter(status=SessionStatus.PUBLISHED)
        )
        similar = get_similar_sessions(target, candidates, limit=4)
        return Response(PublicSessionSerializer(similar, many=True).data)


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
