"""Tests for private personal growth goals, reflections, and unified timeline."""

from __future__ import annotations

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole


@pytest.mark.django_db
def test_growth_ownership_and_timeline():
    alice = User.objects.create_user(email="alice@example.com", name="Alice", role=UserRole.USER)
    bob = User.objects.create_user(email="bob@example.com", name="Bob", role=UserRole.CREATOR)

    c_alice = APIClient()
    c_alice.force_authenticate(user=alice)

    goal = c_alice.post("/api/growth/goals", {"title": "Pause before reacting"}, format="json")
    assert goal.status_code == 201
    goal_id = goal.data["id"]

    refl = c_alice.post(
        "/api/growth/reflections",
        {"prompt": "Evening check-in", "body": "Felt calmer after breathing."},
        format="json",
    )
    assert refl.status_code == 201
    refl_id = refl.data["id"]

    timeline = c_alice.get("/api/growth/timeline")
    assert timeline.status_code == 200
    assert any(e["kind"] == "reflection" for e in timeline.data)

    # Bob (even as creator/practitioner) cannot view or delete Alice's reflections/goals
    c_bob = APIClient()
    c_bob.force_authenticate(user=bob)
    assert len(c_bob.get("/api/growth/reflections").data) == 0
    assert c_bob.delete(f"/api/growth/reflections/{refl_id}").status_code == 404
    assert c_bob.patch(f"/api/growth/goals/{goal_id}", {"archived": True}, format="json").status_code == 404

    # Alice can archive and delete her own records
    assert c_alice.patch(f"/api/growth/goals/{goal_id}", {"archived": True}, format="json").data["archived"] is True
    assert c_alice.delete(f"/api/growth/reflections/{refl_id}").status_code == 204
