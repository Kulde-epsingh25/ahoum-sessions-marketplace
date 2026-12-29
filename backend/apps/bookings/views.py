"""Booking endpoints: reserve, list active/past, cancel, verify-payment, .ics export."""

from __future__ import annotations

from django.conf import settings
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.payments.services import create_payment_order, verify_checkout_payment
from config.exceptions import AppError

from .ics import build_booking_ics
from .models import Booking, BookingStatus
from .serializers import BookingSerializer
from .services import cancel_booking, reserve


class ReserveBookingView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "booking"

    def post(self, request, session_id):
        key = request.headers.get("Idempotency-Key") or request.data.get("idempotency_key", "")
        booking, created = reserve(request.user, session_id, str(key).strip())
        if booking.status == BookingStatus.HELD and booking.price_paise > 0 and not hasattr(booking, "payment"):
            # Create Razorpay order outside the DB lock (P1, P4)
            create_payment_order(booking)
            booking.refresh_from_db()

        data = dict(BookingSerializer(booking).data)
        data["razorpay_key_id"] = settings.RAZORPAY_KEY_ID or None
        return Response(data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class MyBookingsListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        when = request.query_params.get("when", "active").lower()
        now = timezone.now()
        qs = (
            Booking.objects.filter(user=request.user)
            .select_related("session", "payment")
            .order_by("-created_at")
        )
        if when == "active":
            qs = qs.filter(
                status__in=[BookingStatus.HELD, BookingStatus.CONFIRMED, BookingStatus.REFUND_PENDING],
                session__ends_at__gte=now,
            )
        elif when == "past":
            qs = qs.filter(session__ends_at__lt=now) | qs.filter(
                status__in=[BookingStatus.CANCELLED, BookingStatus.EXPIRED, BookingStatus.REFUNDED]
            )
        return Response(BookingSerializer(qs, many=True).data)


class CancelBookingView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        booking = cancel_booking(request.user, booking_id)
        return Response(BookingSerializer(booking).data)


class VerifyPaymentView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        order_id = str(request.data.get("razorpay_order_id", "")).strip()
        payment_id = str(request.data.get("razorpay_payment_id", "")).strip()
        signature = str(request.data.get("razorpay_signature", "")).strip()
        booking = verify_checkout_payment(request.user, booking_id, order_id, payment_id, signature)
        return Response(BookingSerializer(booking).data)


class BookingIcsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, booking_id):
        booking = (
            Booking.objects.select_related("session")
            .filter(pk=booking_id, user=request.user, status=BookingStatus.CONFIRMED)
            .first()
        )
        if not booking:
            raise AppError("Confirmed booking not found.", code="NOT_FOUND", status_code=404)
        ics = build_booking_ics(booking)
        resp = HttpResponse(ics, content_type="text/calendar; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="session-{booking.id}.ics"'
        return resp
