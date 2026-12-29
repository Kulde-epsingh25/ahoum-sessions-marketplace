"""UTC iCalendar (.ics) generator for confirmed bookings (P7)."""

from __future__ import annotations

from datetime import UTC

from .models import Booking


def _ics_dt(dt) -> str:
    return dt.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")


def build_booking_ics(booking: Booking) -> str:
    s = booking.session
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Ahoum SpiritualTech//Sessions Marketplace//EN",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        f"UID:booking-{booking.id}@ahoum-sessions",
        f"DTSTAMP:{_ics_dt(booking.created_at)}",
        f"DTSTART:{_ics_dt(s.starts_at)}",
        f"DTEND:{_ics_dt(s.ends_at)}",
        f"SUMMARY:{s.title}",
        f"DESCRIPTION:Booking ID {booking.id}\\nMeeting Link: {s.meeting_link}",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "\r\n".join(lines) + "\r\n"
