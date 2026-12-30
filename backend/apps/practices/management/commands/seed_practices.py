"""Idempotent seed command for starter self-guided practices."""

from __future__ import annotations

from django.core.management.base import BaseCommand

from apps.practices.models import Practice

STARTER_PRACTICES = [
    {
        "slug": "box-breathing-reset",
        "title": "Box Breathing Reset",
        "description": "A steady four-count breathing rhythm to settle scattered attention and ease everyday tension.",
        "modality": "breathwork",
        "intention": "calm",
        "format": "interactive",
        "duration_minutes": 4,
        "level": "beginner",
        "instructions": [
            "Sit upright with your shoulders relaxed and feet grounded.",
            "Inhale gently through your nose for 4 seconds.",
            "Hold comfortably for 4 seconds without straining.",
            "Exhale slowly for 4 seconds, then rest empty for 4 seconds.",
        ],
        "config": {"inhale": 4, "hold": 4, "exhale": 4, "hold_out": 4, "cycles": 6},
    },
    {
        "slug": "4-7-8-evening-unwind",
        "title": "4-7-8 Evening Unwind",
        "description": "A slower exhale-focused breathing cadence designed to help transition into rest.",
        "modality": "breathwork",
        "intention": "rest",
        "format": "interactive",
        "duration_minutes": 5,
        "level": "beginner",
        "instructions": [
            "Dim the lights and settle into a comfortable seated or reclined posture.",
            "Inhale quietly through the nose for 4 seconds.",
            "Pause gently for 7 seconds.",
            "Exhale softly and steadily for 8 seconds.",
        ],
        "config": {"inhale": 4, "hold": 7, "exhale": 8, "hold_out": 0, "cycles": 5},
    },
    {
        "slug": "quiet-anchor-meditation",
        "title": "Quiet Anchor Meditation",
        "description": "A short unhurried practice of noticing breath, sound, and posture without forcing stillness.",
        "modality": "meditation",
        "intention": "focus",
        "format": "text",
        "duration_minutes": 8,
        "level": "beginner",
        "instructions": [
            "Find a chair or cushion where your spine feels naturally supported.",
            "Soften your gaze or close your eyes gently.",
            "Notice the physical sensation of breathing at the nose, chest, or belly.",
            "Whenever thoughts wander, name them softly and return to the next breath.",
        ],
        "config": {},
    },
    {
        "slug": "morning-clarity-journal",
        "title": "Morning Clarity Journal",
        "description": "Three grounded writing prompts to set an honest direction before the day gathers speed.",
        "modality": "journaling",
        "intention": "focus",
        "format": "text",
        "duration_minutes": 7,
        "level": "beginner",
        "instructions": [
            "Keep a notebook or use the private scratchpad below.",
            "Answer each prompt briefly—no need to polish your wording.",
            "Choose one small, realistic priority to carry into your day.",
        ],
        "config": {
            "prompts": [
                "What feels heaviest or loudest in my mind this morning?",
                "What is one thing that would make today feel meaningful?",
                "How can I meet today with a little more patience?",
            ]
        },
    },
    {
        "slug": "evening-pattern-check-in",
        "title": "Evening Pattern Check-In",
        "description": "Reflect on what gave you energy, what drained it, and what recurring choice stood out today.",
        "modality": "reflection",
        "intention": "reflect",
        "format": "text",
        "duration_minutes": 6,
        "level": "beginner",
        "instructions": [
            "Take three slow breaths to mark the close of the day.",
            "Review one moment of ease and one moment of friction honestly.",
            "Note a single lesson or boundary you want to remember tomorrow.",
        ],
        "config": {
            "prompts": [
                "Which moment today felt most grounded or energizing?",
                "Where did I notice myself rushing, avoiding, or tightening up?",
                "What is one small adjustment I want to try tomorrow?",
            ]
        },
    },
]


class Command(BaseCommand):
    help = "Seed idempotent starter guided practices."

    def handle(self, *args, **options):
        created_count = 0
        for item in STARTER_PRACTICES:
            _, created = Practice.objects.update_or_create(slug=item["slug"], defaults=item)
            if created:
                created_count += 1
        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(STARTER_PRACTICES)} practices ({created_count} newly created)."
            )
        )
