"""Comprehensive backend test suite covering P1–P16, RBAC, webhooks, uploads, and outbox worker."""

from __future__ import annotations

import hashlib
import hmac
import io
import json
import uuid
from datetime import timedelta

import pytest
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import OAuthIdentity, User, UserRole
from apps.accounts.oauth import get_or_create_oauth_user
from apps.accounts.tokens import issue_token_pair
from apps.bookings.models import BookingStatus
from apps.bookings.services import reserve
from apps.catalog.models import Session, SessionStatus
from apps.jobs.management.commands.run_jobs import run_once
from apps.jobs.models import OutboxJob
from apps.payments.models import Payment, PaymentStatus
from apps.payments.services import handle_razorpay_webhook


def _auth_client(user: User) -> APIClient:
    client = APIClient()
    access, _ = issue_token_pair(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


def _make_session(creator: User, *, price_paise: int = 0, capacity: int = 2, offset_h: int = 48, status: str = SessionStatus.PUBLISHED) -> Session:
    starts = timezone.now() + timedelta(hours=offset_h)
    return Session.objects.create(
        creator=creator,
        title=f"Session {uuid.uuid4().hex[:6]}",
        description="Guided practice",
        starts_at=starts,
        ends_at=starts + timedelta(hours=1),
        capacity=capacity,
        price_paise=price_paise,
        cancel_cutoff_hours=24,
        meeting_link="https://meet.jit.si/secret-room-123",
        status=status,
    )


@pytest.mark.django_db
def test_health_check_and_request_id():
    client = APIClient()
    resp = client.get("/api/health/", HTTP_X_REQUEST_ID="trace-123")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
    assert resp["X-Request-ID"] == "trace-123"


@pytest.mark.django_db
def test_oauth_no_email_auto_linking_and_role_readonly():
    u1 = get_or_create_oauth_user("google", "sub-1", "a@example.com", "Alice")
    assert OAuthIdentity.objects.filter(provider="google", subject="sub-1").exists()

    # P9: second provider with same email MUST NOT auto-link
    with pytest.raises(ValueError, match="another sign-in method"):
        get_or_create_oauth_user("github", "sub-2", "a@example.com", "Alice Clone")

    # P11: profile PATCH cannot self-promote role to creator
    c = _auth_client(u1)
    r = c.patch("/api/me", {"name": "Alice Updated", "role": "creator"}, format="json")
    assert r.status_code == 200
    u1.refresh_from_db()
    assert u1.name == "Alice Updated"
    assert u1.role == UserRole.USER


@pytest.mark.django_db
def test_rbac_creator_isolation_and_private_meeting_link():
    c1 = User.objects.create_user(email="c1@example.com", name="Creator 1", role=UserRole.CREATOR)
    c2 = User.objects.create_user(email="c2@example.com", name="Creator 2", role=UserRole.CREATOR)
    u = User.objects.create_user(email="u@example.com", name="User")

    s = _make_session(c1, capacity=2)

    # P15: anonymous catalog & detail hide meeting_link
    anon = APIClient()
    assert "meeting_link" not in anon.get("/api/sessions").json()["results"][0]
    assert "meeting_link" not in anon.get(f"/api/sessions/{s.id}").json()

    # P11: another creator cannot edit or cancel c1's session (returns 404)
    assert _auth_client(c2).patch(f"/api/creator/sessions/{s.id}", {"title": "Hijack"}, format="json").status_code == 404
    assert _auth_client(u).post("/api/creator/sessions", {}, format="json").status_code == 403

    # Owner CAN see meeting_link
    assert _auth_client(c1).get(f"/api/sessions/{s.id}").json()["meeting_link"] == s.meeting_link

    # Confirmed booker CAN see meeting_link
    uc = _auth_client(u)
    b = uc.post(f"/api/sessions/{s.id}/bookings", HTTP_IDEMPOTENCY_KEY="key-1")
    assert b.status_code == 201
    assert uc.get(f"/api/sessions/{s.id}").json()["meeting_link"] == s.meeting_link


@pytest.mark.django_db
def test_creator_overlap_rejected_and_capacity_guard():
    c = User.objects.create_user(email="ov@example.com", role=UserRole.CREATOR)
    u = User.objects.create_user(email="bk@example.com")
    s1 = _make_session(c, offset_h=48, status=SessionStatus.PUBLISHED)
    s2 = _make_session(c, offset_h=48, status=SessionStatus.DRAFT)
    s2.starts_at = s1.starts_at
    s2.ends_at = s1.ends_at
    s2.save()

    client = _auth_client(c)
    assert client.post(f"/api/creator/sessions/{s2.id}/publish").status_code == 409

    # Book 1 seat, then verify capacity cannot drop below 1 (P6)
    reserve(u, s1.id, "idem-cap")
    assert client.patch(f"/api/creator/sessions/{s1.id}", {"capacity": 0}, format="json").status_code in (400, 409)


@pytest.mark.django_db
def test_booking_idempotency_last_seat_and_own_session():
    creator = User.objects.create_user(email="host@example.com", role=UserRole.CREATOR)
    u1 = User.objects.create_user(email="u1@example.com")
    u2 = User.objects.create_user(email="u2@example.com")
    s = _make_session(creator, capacity=1)

    # Own session rejected
    c_host = _auth_client(creator)
    assert c_host.post(f"/api/sessions/{s.id}/bookings", HTTP_IDEMPOTENCY_KEY="h1").status_code == 409

    # P2: repeat Idempotency-Key returns same booking (200)
    c1 = _auth_client(u1)
    r1 = c1.post(f"/api/sessions/{s.id}/bookings", HTTP_IDEMPOTENCY_KEY="same-key")
    r2 = c1.post(f"/api/sessions/{s.id}/bookings", HTTP_IDEMPOTENCY_KEY="same-key")
    assert r1.status_code == 201
    assert r2.status_code == 200
    assert r1.json()["id"] == r2.json()["id"]

    # P1: second user gets 409 SESSION_FULL
    r3 = _auth_client(u2).post(f"/api/sessions/{s.id}/bookings", HTTP_IDEMPOTENCY_KEY="u2-key")
    assert r3.status_code == 409
    assert r3.json()["code"] == "SESSION_FULL"


@pytest.mark.django_db
@override_settings(RAZORPAY_WEBHOOK_SECRET="whsec_test_123")
def test_webhook_dedupe_late_failed_and_refund_outbox():
    creator = User.objects.create_user(email="phost@example.com", role=UserRole.CREATOR)
    u = User.objects.create_user(email="payer@example.com")
    s = _make_session(creator, price_paise=50000, capacity=2)

    booking, _ = reserve(u, s.id, "pay-idem")
    assert booking.status == BookingStatus.HELD
    Payment.objects.create(booking=booking, razorpay_order_id="order_123", amount_paise=50000)

    body = json.dumps({
        "event": "payment.captured",
        "payload": {"payment": {"entity": {"id": "pay_123", "order_id": "order_123", "amount": 50000}}},
    }).encode("utf-8")
    sig = hmac.new(b"whsec_test_123", body, hashlib.sha256).hexdigest()

    # First delivery processes & confirms booking
    assert handle_razorpay_webhook(body, sig, "evt_1") == "processed"
    booking.refresh_from_db()
    assert booking.status == BookingStatus.CONFIRMED

    # P3: replay with same event_id ignored cleanly
    assert handle_razorpay_webhook(body, sig, "evt_1") == "duplicate"

    # P3: late failed event NEVER undoes captured payment
    fail_body = json.dumps({
        "event": "payment.failed",
        "payload": {"payment": {"entity": {"id": "pay_123", "order_id": "order_123"}}},
    }).encode("utf-8")
    fail_sig = hmac.new(b"whsec_test_123", fail_body, hashlib.sha256).hexdigest()
    assert handle_razorpay_webhook(fail_body, fail_sig, "evt_2") == "processed"
    payment = Payment.objects.get(razorpay_order_id="order_123")
    assert payment.status == PaymentStatus.CAPTURED

    # P5: cancel before 24h cutoff queues refund & worker completes it
    resp = _auth_client(u).post(f"/api/bookings/{booking.id}/cancel")
    assert resp.status_code == 200
    assert resp.json()["status"] == BookingStatus.REFUND_PENDING
    assert OutboxJob.objects.filter(kind="process_refund", done_at__isnull=True).exists()
    run_once()
    booking.refresh_from_db()
    assert booking.status == BookingStatus.REFUNDED


@pytest.mark.django_db
def test_upload_validation_rejects_bad_bytes():
    from django.core.files.uploadedfile import SimpleUploadedFile

    from apps.catalog.storage import validate_and_reencode_image

    bad = SimpleUploadedFile("evil.jpg", b"not-a-real-image", content_type="image/jpeg")
    with pytest.raises(Exception, match="valid image"):
        validate_and_reencode_image(bad)

    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(71, 106, 86)).save(buf, format="PNG")
    good = SimpleUploadedFile("ok.png", buf.getvalue(), content_type="image/png")
    data, mime, ext = validate_and_reencode_image(good)
    assert mime == "image/png" and ext == "png" and len(data) > 0


@pytest.mark.django_db
def test_hybrid_search_fuzzy_and_ranked():
    creator = User.objects.create_user(
        email="ananya@example.com", name="Ananya Sharma", role=UserRole.CREATOR
    )
    now = timezone.now()
    breath = Session.objects.create(
        creator=creator,
        title="Morning Breathwork & Pranayama",
        description="Guided nasal breathing for calm focus.",
        starts_at=now + timedelta(hours=72),
        ends_at=now + timedelta(hours=73),
        capacity=10,
        status=SessionStatus.PUBLISHED,
    )
    sound = Session.objects.create(
        creator=creator,
        title="Sound Bath & Deep Rest",
        description="Crystal bowls and gentle stillness.",
        starts_at=now + timedelta(hours=24),
        ends_at=now + timedelta(hours=25),
        capacity=10,
        status=SessionStatus.PUBLISHED,
    )
    Session.objects.create(
        creator=creator,
        title="Evening Gratitude Journaling",
        description="Quiet reflection prompts.",
        starts_at=now + timedelta(hours=48),
        ends_at=now + timedelta(hours=49),
        capacity=10,
        status=SessionStatus.PUBLISHED,
    )

    anon = APIClient()

    # Typo / near-word matches "Morning Breathwork & Pranayama"
    r1 = anon.get("/api/sessions", {"q": "brethwrk"})
    assert r1.status_code == 200
    assert r1.json()["results"][0]["id"] == str(breath.id)

    # Multi-word typo matches "Sound Bath & Deep Rest" first
    r2 = anon.get("/api/sessions", {"q": "sond bth"})
    assert r2.status_code == 200
    assert r2.json()["results"][0]["id"] == str(sound.id)

    # Prefix / stem match
    r3 = anon.get("/api/sessions", {"q": "pranyama"})
    assert r3.status_code == 200
    assert r3.json()["results"][0]["id"] == str(breath.id)

    # Unrelated query returns no results
    r4 = anon.get("/api/sessions", {"q": "zzzzquantum"})
    assert r4.status_code == 200
    assert r4.json()["count"] == 0


@pytest.mark.django_db
@override_settings(RAZORPAY_WEBHOOK_SECRET="whsec_p0_test")
def test_p0_expired_hold_not_oversold_and_authorized_not_confirmed():
    from apps.bookings.services import confirm_booking
    from apps.payments.services import create_payment_order, process_refund_for_booking

    creator = User.objects.create_user(email="cp0@example.com", role=UserRole.CREATOR)
    u1 = User.objects.create_user(email="u1p0@example.com")
    u2 = User.objects.create_user(email="u2p0@example.com")

    session = _make_session(creator, price_paise=50000, capacity=1)
    b1, _ = reserve(u1, session.id, "p0-key-1")
    payment = create_payment_order(b1)

    # Order creation is idempotent for the same booking
    assert create_payment_order(b1).id == payment.id

    # payment.authorized MUST NOT confirm booking prematurely
    auth_body = json.dumps({
        "event": "payment.authorized",
        "payload": {"payment": {"entity": {"id": "pay_auth_1", "order_id": payment.razorpay_order_id, "amount": 50000, "currency": "INR"}}},
    }).encode("utf-8")
    auth_sig = hmac.new(b"whsec_p0_test", auth_body, hashlib.sha256).hexdigest()
    assert handle_razorpay_webhook(auth_body, auth_sig, "evt_auth_1") == "processed"
    b1.refresh_from_db()
    payment.refresh_from_db()
    assert b1.status == BookingStatus.HELD
    assert payment.status == PaymentStatus.AUTHORIZED

    # Currency mismatch webhook MUST NOT capture or confirm
    bad_curr_body = json.dumps({
        "event": "payment.captured",
        "payload": {"payment": {"entity": {"id": "pay_cap_bad", "order_id": payment.razorpay_order_id, "amount": 50000, "currency": "USD"}}},
    }).encode("utf-8")
    bad_curr_sig = hmac.new(b"whsec_p0_test", bad_curr_body, hashlib.sha256).hexdigest()
    assert handle_razorpay_webhook(bad_curr_body, bad_curr_sig, "evt_bad_curr") == "processed"
    b1.refresh_from_db()
    assert b1.status == BookingStatus.HELD

    # Simulate b1's hold expiring BEFORE worker ran, then u2 takes the freed seat
    b1.hold_expires_at = timezone.now() - timedelta(minutes=2)
    b1.save(update_fields=["hold_expires_at"])
    b2, _ = reserve(u2, session.id, "p0-key-2")
    assert b2.status == BookingStatus.HELD

    # Late confirmation of b1 MUST NOT oversell; must transition to REFUND_PENDING
    b1_after = confirm_booking(b1.id)
    assert b1_after.status == BookingStatus.REFUND_PENDING
    session.refresh_from_db()
    assert session.seats_taken == 1
    assert OutboxJob.objects.filter(kind="process_refund", payload__booking_id=str(b1.id)).exists()

    # Refund claim safety: missing payment ID does NOT falsely mark REFUNDED
    payment.razorpay_payment_id = None
    payment.save(update_fields=["razorpay_payment_id"])
    process_refund_for_booking(b1.id)
    b1.refresh_from_db()
    assert b1.status == BookingStatus.REFUND_PENDING

    # Once already actively leased (PROCESSING with future locked_until), duplicate worker skips
    from apps.payments.models import RefundOperation, RefundOperationStatus

    payment.razorpay_payment_id = "pay_auth_1"
    payment.status = PaymentStatus.REFUND_PENDING
    payment.save(update_fields=["razorpay_payment_id", "status"])
    RefundOperation.objects.create(
        booking=b1,
        payment=payment,
        idempotency_key=f"refund:{b1.id}",
        amount_paise=payment.amount_paise,
        status=RefundOperationStatus.PROCESSING,
        locked_until=timezone.now() + timedelta(seconds=60),
    )
    process_refund_for_booking(b1.id)
    payment.refresh_from_db()
    assert payment.refund_id == ""

    # Crash recovery: once the PROCESSING lease expires, the next worker reclaims & finishes refund!
    RefundOperation.objects.filter(booking=b1).update(
        locked_until=timezone.now() - timedelta(seconds=10)
    )
    process_refund_for_booking(b1.id)
    b1.refresh_from_db()
    payment.refresh_from_db()
    assert b1.status == BookingStatus.REFUNDED
    assert payment.refund_id.startswith("rfnd_dev_")


@pytest.mark.django_db
def test_outbox_dead_letter_and_reconcile_seats():
    from django.core.management import call_command

    from apps.jobs.management.commands.run_jobs import MAX_ATTEMPTS

    # Dead-letter exhausted abandoned job
    job = OutboxJob.objects.create(
        kind="process_refund",
        payload={"booking_id": str(uuid.uuid4())},
        locked_at=timezone.now() - timedelta(minutes=10),
        attempts=MAX_ATTEMPTS,
    )
    run_once()
    job.refresh_from_db()
    assert job.dead_lettered_at is not None
    assert job.locked_at is None

    # Seat counter drift detected and repaired by reconcile_seats --fix
    creator = User.objects.create_user(email="rec@example.com", role=UserRole.CREATOR)
    u = User.objects.create_user(email="rec_u@example.com")
    s = _make_session(creator, capacity=5)
    reserve(u, s.id, "rec-key-1")
    Session.objects.filter(pk=s.id).update(seats_taken=4)
    call_command("reconcile_seats", "--fix")
    s.refresh_from_db()
    assert s.seats_taken == 1


@pytest.mark.django_db
def test_discovery_filters_nearby_similar_and_waitlist():
    from apps.catalog.models import SessionCategory, SessionFormat, SessionLocation, SessionTag

    creator = User.objects.create_user(email="disc@example.com", role=UserRole.CREATOR)
    u1 = User.objects.create_user(email="du1@example.com")
    u2 = User.objects.create_user(email="du2@example.com")

    cat_breath = SessionCategory.objects.create(slug="breathwork", name="Breathwork")
    cat_sound = SessionCategory.objects.create(slug="sound", name="Sound Healing")
    tag_calm = SessionTag.objects.create(slug="calm", name="Calm")
    now = timezone.now()

    s1 = Session.objects.create(
        creator=creator,
        title="Morning Breathwork",
        category=cat_breath,
        session_format=SessionFormat.IN_PERSON,
        starts_at=now + timedelta(hours=48),
        ends_at=now + timedelta(hours=49),
        capacity=1,
        price_paise=0,
        status=SessionStatus.PUBLISHED,
    )
    s1.tags.add(tag_calm)
    SessionLocation.objects.create(session=s1, display_name="Delhi Studio", city="New Delhi", latitude=28.6139, longitude=77.2090)

    s2 = Session.objects.create(
        creator=creator,
        title="Evening Breathwork Flow",
        category=cat_breath,
        session_format=SessionFormat.IN_PERSON,
        starts_at=now + timedelta(hours=72),
        ends_at=now + timedelta(hours=73),
        capacity=5,
        price_paise=20000,
        status=SessionStatus.PUBLISHED,
    )
    s2.tags.add(tag_calm)
    SessionLocation.objects.create(session=s2, display_name="Mumbai Studio", city="Mumbai", latitude=19.0760, longitude=72.8777)

    s3 = Session.objects.create(
        creator=creator,
        title="Tibetan Sound Bath",
        category=cat_sound,
        session_format=SessionFormat.REMOTE,
        starts_at=now + timedelta(hours=96),
        ends_at=now + timedelta(hours=97),
        capacity=5,
        price_paise=50000,
        status=SessionStatus.PUBLISHED,
    )

    anon = APIClient()

    # Category & free filters
    assert anon.get("/api/categories").status_code == 200
    assert anon.get("/api/sessions", {"category": "breathwork", "free": "1"}).json()["count"] == 1

    # Nearby filter (10km around New Delhi -> only s1)
    nearby = anon.get("/api/sessions", {"lat": "28.61", "lng": "77.21", "radius_km": "10"}).json()
    assert nearby["count"] == 1 and nearby["results"][0]["id"] == str(s1.id)

    # Similar sessions: s2 shares category, tag, and format with s1 -> ranked above s3
    sim = anon.get(f"/api/sessions/{s1.id}/similar").json()
    assert len(sim) == 2
    assert sim[0]["id"] == str(s2.id)
    assert sim[1]["id"] == str(s3.id)

    # Waitlist: rejected while seats available, accepted when full
    c2 = _auth_client(u2)
    assert c2.post(f"/api/sessions/{s1.id}/waitlist").status_code == 409
    reserve(u1, s1.id, "wl-fill-1")
    wl = c2.post(f"/api/sessions/{s1.id}/waitlist")
    assert wl.status_code == 201
    assert c2.get("/api/me/waitlist").json()[0]["session_id"] == str(s1.id)


@pytest.mark.django_db
@override_settings(RAZORPAY_WEBHOOK_SECRET="whsec_audit_test")
def test_readiness_audit_history_payment_attempt_and_requeue():
    from django.core.management import call_command

    from apps.bookings.models import BookingStatusHistory
    from apps.payments.models import PaymentAttempt, WebhookEvent, WebhookStatus

    anon = APIClient()
    ready = anon.get("/api/ready/")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"
    assert ready.json()["database"] == "up"
    assert ready.json()["cache"] == "up"

    # BookingStatusHistory + PaymentAttempt + WebhookEvent inbox status
    creator = User.objects.create_user(email="aud_c@example.com", role=UserRole.CREATOR)
    u = User.objects.create_user(email="aud_u@example.com")
    s = _make_session(creator, price_paise=40000, capacity=2)
    booking, _ = reserve(u, s.id, "aud-idem-1")
    payment = Payment.objects.create(booking=booking, razorpay_order_id="order_aud_1", amount_paise=40000)

    body = json.dumps({
        "event": "payment.captured",
        "payload": {"payment": {"entity": {"id": "pay_aud_1", "order_id": "order_aud_1", "amount": 40000, "currency": "INR"}}},
    }).encode("utf-8")
    sig = hmac.new(b"whsec_audit_test", body, hashlib.sha256).hexdigest()
    assert handle_razorpay_webhook(body, sig, "evt_aud_1") == "processed"

    ev = WebhookEvent.objects.get(event_id="evt_aud_1")
    assert ev.status == WebhookStatus.PROCESSED
    assert len(ev.payload_sha256) == 64
    assert PaymentAttempt.objects.filter(payment=payment, status=PaymentStatus.CAPTURED).exists()
    assert BookingStatusHistory.objects.filter(booking=booking, to_status=BookingStatus.CONFIRMED).exists()

    # requeue_dead_letters resets dead-lettered job cleanly
    dead = OutboxJob.objects.create(
        kind="process_refund",
        payload={},
        attempts=5,
        dead_lettered_at=timezone.now(),
    )
    call_command("requeue_dead_letters", "--kind", "process_refund")
    dead.refresh_from_db()
    assert dead.dead_lettered_at is None
    assert dead.attempts == 0


@pytest.mark.django_db
@override_settings(RAZORPAY_WEBHOOK_SECRET="whsec_async_test")
def test_async_webhook_inbox_attempt_dedupe_and_claim_token():
    from django.core.management import call_command

    from apps.bookings.models import BookingStatusHistory
    from apps.catalog.services import cancel_creator_session
    from apps.jobs.management.commands.run_jobs import renew_lease
    from apps.payments.models import (
        OrderCreationState,
        PaymentAttempt,
        WebhookEvent,
        WebhookStatus,
    )
    from apps.payments.services import create_payment_order

    creator = User.objects.create_user(email="as_c@example.com", role=UserRole.CREATOR)
    u = User.objects.create_user(email="as_u@example.com")
    s = _make_session(creator, price_paise=50000, capacity=2)
    booking, _ = reserve(u, s.id, "async-idem-1")
    payment = create_payment_order(booking)
    assert payment.order_creation_state == OrderCreationState.READY

    # HTTP webhook endpoint persists receipt ONLY (processed_at is None until worker runs)
    anon = APIClient()
    auth_body = json.dumps({
        "event": "payment.authorized",
        "payload": {"payment": {"entity": {"id": "pay_same_1", "order_id": payment.razorpay_order_id, "amount": 50000, "currency": "INR"}}},
    }).encode("utf-8")
    auth_sig = hmac.new(b"whsec_async_test", auth_body, hashlib.sha256).hexdigest()
    resp = anon.post(
        "/api/webhooks/razorpay",
        data=auth_body,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=auth_sig,
        HTTP_X_RAZORPAY_EVENT_ID="evt_async_1",
    )
    assert resp.status_code == 200 and resp.json()["status"] == "accepted"
    ev = WebhookEvent.objects.get(event_id="evt_async_1")
    assert ev.status == WebhookStatus.PENDING
    assert ev.processed_at is None

    # Worker processes webhook asynchronously and sets processed_at
    run_once()
    ev.refresh_from_db()
    assert ev.status == WebhookStatus.PROCESSED
    assert ev.processed_at is not None

    # Same provider_payment_id in captured & late failed events -> STILL ONE PaymentAttempt, never downgraded!
    cap_body = json.dumps({
        "event": "payment.captured",
        "payload": {"payment": {"entity": {"id": "pay_same_1", "order_id": payment.razorpay_order_id, "amount": 50000, "currency": "INR"}}},
    }).encode("utf-8")
    cap_sig = hmac.new(b"whsec_async_test", cap_body, hashlib.sha256).hexdigest()
    handle_razorpay_webhook(cap_body, cap_sig, "evt_async_2")

    fail_body = json.dumps({
        "event": "payment.failed",
        "payload": {"payment": {"entity": {"id": "pay_same_1", "order_id": payment.razorpay_order_id, "error_code": "BAD"}}},
    }).encode("utf-8")
    fail_sig = hmac.new(b"whsec_async_test", fail_body, hashlib.sha256).hexdigest()
    handle_razorpay_webhook(fail_body, fail_sig, "evt_async_3")

    attempts = PaymentAttempt.objects.filter(payment=payment, provider_payment_id="pay_same_1")
    assert attempts.count() == 1
    assert attempts.first().status == PaymentStatus.CAPTURED

    # renew_lease rejects wrong claim token
    job = OutboxJob.objects.create(kind="expire_hold", payload={}, claim_token=uuid.uuid4())
    assert renew_lease(job.id, uuid.uuid4()) is False
    assert renew_lease(job.id, job.claim_token) is True

    # Creator cancellation goes through central transition_booking and writes history
    cancel_creator_session(creator, s.id)
    assert BookingStatusHistory.objects.filter(
        booking=booking, to_status=BookingStatus.REFUND_PENDING, reason="creator_cancelled_session"
    ).exists()

    # Ops commands execute cleanly
    call_command("reprocess_webhooks", "--dry-run")
    call_command("reconcile_payments")

    # Notifications API returns session_cancelled notification and marks it read
    uc = _auth_client(u)
    notifs = uc.get("/api/me/notifications").json()
    assert any(n["kind"] == "session_cancelled" for n in notifs)
    nid = notifs[0]["id"]
    assert uc.post(f"/api/me/notifications/{nid}/read").json()["read_at"] is not None


@pytest.mark.django_db
def test_email_register_login_and_github_unconfigured():
    anon = APIClient()

    # Register with email & password
    r = anon.post(
        "/api/auth/register",
        {"name": "Maya Rao", "email": "maya@example.com", "password": "strongpassword123"},
        format="json",
    )
    assert r.status_code == 201
    assert "access" in r.json() and r.json()["user"]["email"] == "maya@example.com"

    # Duplicate email rejected cleanly
    dup = anon.post(
        "/api/auth/register",
        {"name": "Maya Two", "email": "maya@example.com", "password": "strongpassword123"},
        format="json",
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad = anon.post(
        "/api/auth/login",
        {"email": "maya@example.com", "password": "wrongpassword"},
        format="json",
    )
    assert bad.status_code == 401

    # Correct login succeeds
    ok = anon.post(
        "/api/auth/login",
        {"email": "maya@example.com", "password": "strongpassword123"},
        format="json",
    )
    assert ok.status_code == 200 and "access" in ok.json()

    # GitHub OAuth unconfigured returns 503 for API clients
    gh = anon.get("/api/auth/github/start")
    assert gh.status_code == 503
