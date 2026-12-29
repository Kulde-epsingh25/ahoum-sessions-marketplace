"""Booking serializers (exposes meeting_link only on confirmed owner bookings — P15)."""

from rest_framework import serializers

from apps.catalog.storage import public_image_url

from .models import Booking, BookingStatus


class BookingSerializer(serializers.ModelSerializer):
    session_title = serializers.CharField(source="session.title", read_only=True)
    session_starts_at = serializers.DateTimeField(source="session.starts_at", read_only=True)
    session_ends_at = serializers.DateTimeField(source="session.ends_at", read_only=True)
    session_creator_tz = serializers.CharField(source="session.creator_tz", read_only=True)
    session_image_url = serializers.SerializerMethodField()
    meeting_link = serializers.SerializerMethodField()
    razorpay_order_id = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = [
            "id",
            "session_id",
            "session_title",
            "session_starts_at",
            "session_ends_at",
            "session_creator_tz",
            "session_image_url",
            "status",
            "hold_expires_at",
            "price_paise",
            "cutoff_hours",
            "starts_at_booked",
            "schedule_changed",
            "meeting_link",
            "razorpay_order_id",
            "created_at",
        ]
        read_only_fields = fields

    def get_session_image_url(self, obj: Booking) -> str:
        return public_image_url(obj.session.image_key)

    def get_meeting_link(self, obj: Booking) -> str | None:
        if obj.status == BookingStatus.CONFIRMED:
            return obj.session.meeting_link
        return None

    def get_razorpay_order_id(self, obj: Booking) -> str | None:
        payment = getattr(obj, "payment", None)
        return payment.razorpay_order_id if payment else None


class CreatorBookingRowSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.name", read_only=True)
    user_email = serializers.CharField(source="user.email", read_only=True)

    class Meta:
        model = Booking
        fields = ["id", "user_name", "user_email", "status", "price_paise", "schedule_changed", "created_at"]
        read_only_fields = fields
