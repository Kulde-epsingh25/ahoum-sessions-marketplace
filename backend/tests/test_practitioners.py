"""Tests for public practitioner discovery and creator self-profile management."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole
from apps.catalog.models import Session, SessionCategory, SessionStatus
from apps.practitioners.models import PractitionerProfile


@pytest.mark.django_db
def test_practitioners_list_and_filters():
    creator = User.objects.create_user(email="guide@example.com", name="Meera", role=UserRole.CREATOR)
    cat = SessionCategory.objects.create(slug="breathwork", name="Breathwork")
    now = timezone.now()
    Session.objects.create(
        creator=creator,
        title="Evening Breathwork",
        description="Calm breathing.",
        category=cat,
        starts_at=now + timedelta(days=1),
        ends_at=now + timedelta(days=1, hours=1),
        capacity=10,
        price_paise=49900,
        status=SessionStatus.PUBLISHED,
    )
    PractitionerProfile.objects.create(
        user=creator,
        headline="Breathwork & Somatic Guide",
        bio="Guiding gentle evening practices.",
        modalities=["Breathwork", "Meditation"],
        languages=["English", "Hindi"],
        years_experience=6,
        is_verified=False,
    )

    client = APIClient()
    res = client.get("/api/practitioners")
    assert res.status_code == 200
    assert len(res.data) == 1
    item = res.data[0]
    assert item["name"] == "Meera"
    assert item["is_verified"] is False
    assert item["upcoming_sessions_count"] == 1

    # Filter by modality
    assert len(client.get("/api/practitioners?modality=breathwork").data) == 1
    assert len(client.get("/api/practitioners?modality=tarot").data) == 0
    # Filter by language
    assert len(client.get("/api/practitioners?language=hindi").data) == 1
    assert len(client.get("/api/practitioners?language=french").data) == 0


@pytest.mark.django_db
def test_creator_cannot_self_verify():
    creator = User.objects.create_user(email="c@example.com", name="Rohan", role=UserRole.CREATOR)
    client = APIClient()
    client.force_authenticate(user=creator)

    res = client.patch(
        "/api/me/practitioner-profile",
        {"headline": "Mindfulness Facilitator", "is_verified": True, "modalities": ["Meditation"]},
        format="json",
    )
    assert res.status_code == 200
    assert res.data["headline"] == "Mindfulness Facilitator"
    assert res.data["is_verified"] is False

    profile = PractitionerProfile.objects.get(user=creator)
    assert profile.is_verified is False


@pytest.mark.django_db
def test_regular_user_cannot_edit_practitioner_profile():
    user = User.objects.create_user(email="u@example.com", name="Asha", role=UserRole.USER)
    client = APIClient()
    client.force_authenticate(user=user)

    res = client.get("/api/me/practitioner-profile")
    assert res.status_code == 403
