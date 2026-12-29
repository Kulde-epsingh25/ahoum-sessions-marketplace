"""Idempotent demo data seeder (`python manage.py seed_demo`)."""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User, UserRole
from apps.catalog.models import Session, SessionStatus


class Command(BaseCommand):
    help = "Seed sample creator and published sessions for local demo."

    def handle(self, *args, **options) -> None:
        creator, _ = User.objects.get_or_create(
            email="guide@ahoum.demo",
            defaults={"name": "Ananya Sharma", "role": UserRole.CREATOR},
        )
        now = timezone.now().replace(minute=0, second=0, microsecond=0)
        samples = [
            (
                "Morning Breathwork & Pranayama",
                "A guided 60-minute breathwork session to calm the nervous system and begin the day grounded.",
                24,
                1,
                15,
                0,
                "https://meet.jit.si/ahoum-morning-breathwork",
            ),
            (
                "Sound Bath & Deep Rest",
                "Evening Tibetan singing bowl sound immersion for deep relaxation and nervous system reset.",
                48,
                1.5,
                10,
                49900,
                "https://meet.jit.si/ahoum-sound-bath",
            ),
            (
                "Mindful Journaling Circle",
                "Reflective writing prompts and quiet community sharing to build clarity and emotional balance.",
                72,
                1,
                20,
                29900,
                "https://meet.jit.si/ahoum-journaling",
            ),
            (
                "Intro to Vedic Meditation",
                "Beginner-friendly exploration of mantra meditation habits, posture, and daily practice.",
                96,
                1,
                12,
                0,
                "https://meet.jit.si/ahoum-vedic-intro",
            ),
        ]
        created = 0
        for title, desc, offset_h, dur_h, cap, price, link in samples:
            starts = now + timedelta(hours=offset_h)
            ends = starts + timedelta(hours=dur_h)
            _, was_created = Session.objects.get_or_create(
                creator=creator,
                title=title,
                defaults={
                    "description": desc,
                    "starts_at": starts,
                    "ends_at": ends,
                    "creator_tz": "Asia/Kolkata",
                    "capacity": cap,
                    "price_paise": price,
                    "cancel_cutoff_hours": 24,
                    "meeting_link": link,
                    "status": SessionStatus.PUBLISHED,
                },
            )
            if was_created:
                created += 1
        self.stdout.write(self.style.SUCCESS(f"Seeded {created} new demo session(s)."))
