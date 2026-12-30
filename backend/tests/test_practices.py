"""Tests for self-guided practices list, filtering, save toggle, and completion."""

from __future__ import annotations

import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole


@pytest.mark.django_db
def test_seed_and_filter_practices():
    call_command("seed_practices")
    client = APIClient()

    res = client.get("/api/practices")
    assert res.status_code == 200
    assert len(res.data) == 5

    breathwork = client.get("/api/practices?modality=breathwork")
    assert breathwork.status_code == 200
    assert len(breathwork.data) == 2

    calm = client.get("/api/practices?intention=calm")
    assert calm.status_code == 200
    assert len(calm.data) == 1
    assert calm.data[0]["slug"] == "box-breathing-reset"


@pytest.mark.django_db
def test_save_and_complete_require_auth_and_persist():
    call_command("seed_practices")
    client = APIClient()

    assert client.post("/api/practices/box-breathing-reset/save").status_code == 401
    assert client.post("/api/practices/box-breathing-reset/complete").status_code == 401

    user = User.objects.create_user(email="p@example.com", name="Priya", role=UserRole.USER)
    client.force_authenticate(user=user)

    saved = client.post("/api/practices/box-breathing-reset/save")
    assert saved.status_code == 200
    assert saved.data["user_saved"] is True

    unsaved = client.post("/api/practices/box-breathing-reset/save")
    assert unsaved.status_code == 200
    assert unsaved.data["user_saved"] is False

    done = client.post("/api/practices/box-breathing-reset/complete")
    assert done.status_code == 200
    assert done.data["user_completed_count"] == 1
    assert done.data["user_last_completed_at"] is not None
