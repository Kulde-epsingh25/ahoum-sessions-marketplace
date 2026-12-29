"""Multi-threaded concurrency proofs (requires PostgreSQL: USE_POSTGRES_TESTS=1).

SQLite does not enforce row-level SELECT ... FOR UPDATE locks across concurrent
connections, so these tests skip cleanly unless running on PostgreSQL.
"""

from __future__ import annotations

import os
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from django.db import close_old_connections
from django.utils import timezone

from apps.accounts.models import User, UserRole
from apps.bookings.services import reserve
from apps.catalog.models import Session, SessionStatus
from apps.catalog.services import publish_creator_session
from config.exceptions import AppError

requires_postgres = pytest.mark.skipif(
    os.environ.get("USE_POSTGRES_TESTS") != "1",
    reason="Real SELECT FOR UPDATE concurrency tests require PostgreSQL (USE_POSTGRES_TESTS=1).",
)


@requires_postgres
@pytest.mark.django_db(transaction=True)
def test_20_users_compete_for_last_seat():
    creator = User.objects.create_user(email="pg_host@example.com", role=UserRole.CREATOR)
    users = [User.objects.create_user(email=f"pg_u{i}@example.com") for i in range(20)]
    starts = timezone.now() + timedelta(hours=48)
    session = Session.objects.create(
        creator=creator,
        title="Last Seat Race",
        starts_at=starts,
        ends_at=starts + timedelta(hours=1),
        capacity=1,
        status=SessionStatus.PUBLISHED,
    )

    def attempt(idx: int) -> str:
        close_old_connections()
        try:
            reserve(users[idx], session.id, f"race-{idx}")
            return "ok"
        except AppError as exc:
            return exc.default_code

    with ThreadPoolExecutor(max_workers=20) as pool:
        results = list(pool.map(attempt, range(20)))

    session.refresh_from_db()
    assert results.count("ok") == 1
    assert results.count("SESSION_FULL") == 19
    assert session.seats_taken == 1


@requires_postgres
@pytest.mark.django_db(transaction=True)
def test_concurrent_overlapping_publish_serialized():
    creator = User.objects.create_user(email="pg_overlap@example.com", role=UserRole.CREATOR)
    starts = timezone.now() + timedelta(hours=72)
    s1 = Session.objects.create(
        creator=creator,
        title="Overlap Draft A",
        starts_at=starts,
        ends_at=starts + timedelta(hours=1),
        capacity=5,
        status=SessionStatus.DRAFT,
    )
    s2 = Session.objects.create(
        creator=creator,
        title="Overlap Draft B",
        starts_at=starts,
        ends_at=starts + timedelta(hours=1),
        capacity=5,
        status=SessionStatus.DRAFT,
    )

    def pub(sid):
        close_old_connections()
        try:
            publish_creator_session(creator, sid)
            return "ok"
        except AppError as exc:
            return exc.default_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(pub, [s1.id, s2.id]))

    assert results.count("ok") == 1
    assert results.count("SESSION_OVERLAP") == 1
