from __future__ import annotations

from .models import Notification


def notify_user(user_id, kind: str, title: str, body: str = "") -> Notification:
    """Create a persistent in-app notification for a user."""
    return Notification.objects.create(
        user_id=user_id,
        kind=kind,
        title=title,
        body=body,
    )
