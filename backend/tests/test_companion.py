"""Tests for AI Companion ownership isolation, dev preview labeling, and crisis safety."""

from __future__ import annotations

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole


@pytest.mark.django_db
def test_companion_requires_auth_and_isolates_conversations():
    anon = APIClient()
    assert anon.get("/api/companion/conversations").status_code == 401

    alice = User.objects.create_user(email="alice@example.com", name="Alice", role=UserRole.USER)
    bob = User.objects.create_user(email="bob@example.com", name="Bob", role=UserRole.CREATOR)

    c_alice = APIClient()
    c_alice.force_authenticate(user=alice)
    created = c_alice.post("/api/companion/conversations", {}, format="json")
    assert created.status_code == 201
    conv_id = created.data["id"]

    # Bob (even as a creator/practitioner) cannot read or delete Alice's conversation
    c_bob = APIClient()
    c_bob.force_authenticate(user=bob)
    assert c_bob.get(f"/api/companion/conversations/{conv_id}").status_code == 404
    assert c_bob.delete(f"/api/companion/conversations/{conv_id}").status_code == 404
    assert len(c_bob.get("/api/companion/conversations").data) == 0


@pytest.mark.django_db
def test_companion_reply_and_crisis_safety_guardrail():
    user = User.objects.create_user(email="sam@example.com", name="Sam", role=UserRole.USER)
    client = APIClient()
    client.force_authenticate(user=user)

    conv_id = client.post("/api/companion/conversations", {}, format="json").data["id"]

    normal = client.post(
        f"/api/companion/conversations/{conv_id}/messages",
        {"content": "I have been feeling distracted lately and need help focusing."},
        format="json",
    )
    assert normal.status_code == 201
    assert normal.data["assistant_message"]["provider"] == "dev_preview"
    assert normal.data["assistant_message"]["safety_flagged"] is False

    crisis = client.post(
        f"/api/companion/conversations/{conv_id}/messages",
        {"content": "I feel hopeless and want to hurt myself."},
        format="json",
    )
    assert crisis.status_code == 201
    assert crisis.data["assistant_message"]["provider"] == "safety"
    assert crisis.data["assistant_message"]["safety_flagged"] is True
    assert "14416" in crisis.data["assistant_message"]["content"]

    assert client.delete(f"/api/companion/conversations/{conv_id}").status_code == 204
