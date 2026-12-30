"""Provider-agnostic AI Companion service boundary with crisis safety guardrails."""

from __future__ import annotations

import re
from dataclasses import dataclass

CRISIS_PATTERNS = [
    r"\bsuicid(e|al)\b",
    r"\bkill myself\b",
    r"\bend my life\b",
    r"\bself[- ]harm\b",
    r"\bhurt myself\b",
    r"\bwant to die\b",
]

CRISIS_RESPONSE = (
    "It sounds like you may be going through a very difficult moment. "
    "I am an AI reflection tool, not a crisis counselor or medical professional, "
    "and I cannot provide emergency support.\n\n"
    "Please consider reaching out right now to someone you trust or a dedicated helpline:\n"
    "- India (Tele-MANAS): 14416 or 1-800-891-4416 (24/7, free)\n"
    "- India (Kiran): 1800-599-0019\n"
    "- International: findahelpline.com\n\n"
    "If you are in immediate physical danger, please contact local emergency services."
)


@dataclass(frozen=True)
class AIReply:
    content: str
    provider: str
    safety_flagged: bool = False


def has_crisis_signal(text: str) -> bool:
    lowered = text.lower()
    return any(re.search(pattern, lowered) for pattern in CRISIS_PATTERNS)


def generate_companion_reply(user_text: str) -> AIReply:
    """Return a safety escalation or a clearly labeled local preview reflection prompt.

    External LLM provider integration plugs in here once API credentials and
    moderation settings are configured in the environment.
    """
    if has_crisis_signal(user_text):
        return AIReply(content=CRISIS_RESPONSE, provider="safety", safety_flagged=True)

    lowered = user_text.lower()
    if "breath" in lowered or "anxious" in lowered or "stress" in lowered:
        content = (
            "That sounds like a lot to carry right now. You might try one slow breath—"
            "or open the 4-minute Box Breathing Reset in Guided Practices.\n\n"
            "When you notice that tension, where does it show up first in your body?"
        )
    elif "pattern" in lowered or "repeat" in lowered:
        content = (
            "Noticing a recurring pattern is already a thoughtful place to start. "
            "What usually happens right before the pattern begins—and what do you wish "
            "you had a little more space for in that moment?"
        )
    elif "focus" in lowered or "distract" in lowered:
        content = (
            "It is completely natural for attention to scatter when several things compete "
            "for space. If you set everything else down for the next hour, what is the one "
            "small step that would matter most?"
        )
    else:
        content = (
            "Thank you for putting that into words. To help you reflect a little further: "
            "what feels most important about this for you right now, and what kind of support "
            "would feel most helpful—quiet journaling, a short breathing practice, or talking "
            "with a human practitioner?"
        )

    return AIReply(content=content, provider="dev_preview", safety_flagged=False)
