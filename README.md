# Ahoum SpiritualTech — Sessions Marketplace

Full-stack **Sessions Marketplace** built with **React + Vite + TypeScript + Tailwind**, **Django 5.2 LTS + DRF**, **PostgreSQL 16**, **Redis 7**, **MinIO (S3)**, and **Nginx** — orchestrated with a single `docker compose up --build` command.

---

## Architecture Highlights

- **Single-Origin Reverse Proxy (Nginx):** Exposes only port `80` (`/` → React SPA, `/api/` → Django/Gunicorn, `/media/` → read-only MinIO prefix). Eliminates CORS friction and keeps `HttpOnly` refresh cookies strictly scoped to `/api/auth/`.
- **Clean Service Layer:** All seat reservations, expirations, confirmations, and cancellations live inside `backend/apps/bookings/services.py` using deadlock-free lock ordering (`User → Session → Booking`).
- **Transactional Outbox Worker:** Dedicated `worker` container (`python manage.py run_jobs`) processes hold expiry and idempotent Razorpay refunds using `SELECT ... FOR UPDATE SKIP LOCKED`, lease recovery, and graceful `SIGTERM` shutdown.
- **Security by Design:** Google OAuth 2.0 + PKCE + `state`/`nonce`, strict `(provider, subject)` identity linking (no email auto-link takeover), in-memory short-lived access JWT + rotating `HttpOnly` refresh cookie with `navigator.locks`, private `meeting_link` hidden from public serializers, and server-proxied Pillow-re-encoded image uploads.

---

## Quick Start (Docker Compose)

1. **Clone & configure environment**
   ```bash
   git clone https://github.com/Kulde-epsingh25/ahoum-sessions-marketplace.git
   cd ahoum-sessions-marketplace
   cp .env.example .env
   ```
   Edit `.env` to set a strong `DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, and `MINIO_ROOT_PASSWORD`. (Google OAuth and Razorpay keys are optional for local demo boot — the stack starts cleanly without them.)

2. **Start the entire stack**
   ```bash
   docker compose up --build
   ```

3. **Seed sample demo sessions** (in a second terminal)
   ```bash
   docker compose exec backend python manage.py seed_demo
   ```

4. **Open the app**
   - Marketplace UI: `http://localhost`
   - Health check: `http://localhost/api/health/`
   - OpenAPI / Swagger UI: `http://localhost/api/docs/`

---

## Google OAuth Client Setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials → Create OAuth client ID (Web application)**.
2. Set **Authorized JavaScript origins** to `http://localhost`.
3. Set **Authorized redirect URI** to `http://localhost/api/auth/google/callback`.
4. Copy Client ID and Client Secret into `.env`:
   ```env
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_REDIRECT_URI=http://localhost/api/auth/google/callback
   ```
5. Restart `backend`: `docker compose restart backend`.

*(When `DJANGO_DEBUG=1` and `ALLOW_DEV_LOGIN=1`, a clearly labeled local dev sign-in shortcut is available on `/auth/done` and automatically disabled in production.)*

---

## Razorpay Test Mode & Webhooks (Optional Bonus)

1. Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` from Razorpay Test Mode to `.env`.
2. For local webhook testing, tunnel port `80` (e.g. ngrok/cloudflared) and point Razorpay webhooks to `https://<tunnel>/api/webhooks/razorpay` for `payment.captured`, `payment.authorized`, and `payment.failed`.

---

## Example Demo Flow

1. Visit `http://localhost` and browse the public session catalog (search, pagination, availability).
2. Click **Sign in** → Google OAuth (or local Dev shortcut).
3. On **Bookings (`/dashboard`)**, click **Become a Creator** → open **Creator Studio (`/creator`)**.
4. Create a draft session (set title, start/end time, capacity, price, private meeting link) and click **Publish**.
5. Sign in as a second user, open the session detail page, click **Book Now** (idempotent), verify the private meeting link unlocks once confirmed, and test cancellation.

---

## Edge Cases Handled & Test Coverage

| Problem | Protection Implemented | Verified By |
| :--- | :--- | :--- |
| Last-seat double booking | `select_for_update` + `CHECK (0 <= seats_taken <= capacity)` | `test_booking_idempotency_last_seat_and_own_session` |
| Double-click / retry | `Idempotency-Key` + partial `UniqueConstraint` | `test_booking_idempotency_last_seat_and_own_session` |
| Duplicate / out-of-order webhooks | Raw-body HMAC-SHA256 + unique `WebhookEvent(event_id)` + forward-only confirm | `test_webhook_dedupe_late_failed_and_refund_outbox` |
| Cancellation & refunds | Price/cutoff snapshot + `OutboxJob` refund processing | `test_webhook_dedupe_late_failed_and_refund_outbox` |
| OAuth email takeover | Strict `(provider, subject)` lookup (no auto-link by email) | `test_oauth_no_email_auto_linking_and_role_readonly` |
| RBAC & private meeting links | Creator ownership filtering (`404`) + stripped public serializer | `test_rbac_creator_isolation_and_private_meeting_link` |
| Creator schedule overlap | Overlap check + `409 SESSION_OVERLAP` | `test_creator_overlap_rejected_and_capacity_guard` |
| Unsafe image uploads | Server-proxied `boto3`, 5 MB cap, Pillow re-encode (no presigned PUT) | `test_upload_validation_rejects_bad_bytes` |
| Correlation tracing | `X-Request-ID` header + structured JSON logs | `test_health_check_and_request_id` |
| Backup & restore | `scripts/backup_db.sh` (`pg_dump` + temp DB restore check) | Script included |

---

## Local Verification Commands

```bash
# Backend tests & lint
cd backend && pytest -v && ruff check config apps tests

# Frontend type-check & production build
cd frontend && npm ci && npm run build
```
