from django.urls import path

from .views import (
    BookingIcsView,
    CancelBookingView,
    MyBookingsListView,
    ReserveBookingView,
    VerifyPaymentView,
)

urlpatterns = [
    path("sessions/<uuid:session_id>/bookings", ReserveBookingView.as_view(), name="reserve-booking"),
    path("bookings", MyBookingsListView.as_view(), name="my-bookings"),
    path("bookings/<uuid:booking_id>/cancel", CancelBookingView.as_view(), name="cancel-booking"),
    path("bookings/<uuid:booking_id>/verify-payment", VerifyPaymentView.as_view(), name="verify-payment"),
    path("bookings/<uuid:booking_id>/calendar.ics", BookingIcsView.as_view(), name="booking-ics"),
]
