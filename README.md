# Ahoum SpiritualTech — Sessions Marketplace

Full-stack **Sessions Marketplace** built with **React 19 + Vite 6 + TypeScript + Tailwind**, **Django 5.2 LTS + DRF**, **PostgreSQL 16**, **Redis 7**, **MinIO (S3)**, and **Nginx** — orchestrated with a single `docker compose up --build` command.

---

## Architecture Highlights

- **Single-Origin Reverse Proxy (Nginx):** Exposes only port `80` (`/` → React SPA, `/api/` → Django/Gunicorn, `/media/` → read-only MinIO prefix) with split rate-limit zones (`auth_limit`, `booking_limit`, `search_limit`, `api_limit`), `limit_conn conn_per_ip 30`, slow-client timeouts, security headers, and a commented Cloudflare real-IP trust block.
- **Transactional Reliability & Lock Order:** All seat, hold, expiry, payment, refund, and cancellation transitions follow one documented global lock order: **`User → Session → Booking → Payment → RefundOperation`**. No external Razorpay HTTP calls run inside database row locks.
- **Centralized Booking State Machine:** `transition_booking()` in `backend/apps/bookings/services.py` enforces `ALLOWED_TRANSITIONS` and writes append-only `BookingStatusHistory` records for every lifecycle change.
- **Crash-Recoverable Payment & Webhook System:**
  - `Payment.order_creation_state` (`CREATING` / `READY` / `FAILED` / `RECONCILIATION_REQUIRED`) with lease protection for concurrent order creation.
  - `PaymentAttempt` deduplicated by conditional `UniqueConstraint(fields=["payment", "provider_payment_id"], condition=~Q(provider_payment_id=""))` with forward-only rank guards so late `failed` events never downgrade `captured`.
  - Async durable `WebhookEvent` inbox: HTTP receipt verifies raw-body HMAC-SHA256, persists `PENDING` with `received_at` (`processed_at = NULL`), and enqueues `OutboxJob("process_webhook")`.
  - Dedicated `RefundOperation` lease table (`PENDING` / `PROCESSING` / `SUCCEEDED` / `RETRYABLE_FAILURE` / `PERMANENT_FAILURE`) so crashed refund workers automatically recover without double-refunding.
- **Outbox Worker (`run_jobs`):** Uses `SELECT ... FOR UPDATE SKIP LOCKED`, UUID `claim_token` ownership checks on completion/failure/`renew_lease`, bounded exponential backoff **with jitter**, dead-lettering at `MAX_ATTEMPTS`, and graceful `SIGTERM` drain.
- **Hybrid Search & Discovery:**
  - PostgreSQL FTS (`title` weight `A`, `description` weight `B`, matched to GIN index in `catalog.0002_postgres_search_indexes`) + `pg_trgm` trigram similarity for typos/near-words, with a deterministic SQLite fuzzy fallback for local preview.
  - `SessionCategory`, `SessionTag`, `SessionFormat`, `SessionLocation` (public venue/region + bounding-box/Haversine nearby search), weighted similar-session recommendations (`0.35·C + 0.25·T + 0.20·D + 0.10·F + 0.10·P`), and `WaitlistEntry`.
- **Security by Design:** Google OAuth 2.0 + strict `(provider, subject)` linking, in-memory short-lived access JWT + rotating `HttpOnly` refresh cookie, `REDIS_URL` enforced in production (`config.settings.prod`), private `meeting_link` hidden from public serializers, and server-proxied Pillow-re-encoded image uploads.

---

## Quick Start (Docker Compose)

1. **Clone & configure environment**
   ```bash
   git clone https://github.com/Kulde-epsingh25/ahoum-sessions-marketplace.git
   cd ahoum-sessions-marketplace
   cp .env.example .env
   ```
   Set a strong `DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, and `MINIO_ROOT_PASSWORD` in `.env`. (Google OAuth and Razorpay keys are optional for local demo boot.)

2. **Start the entire stack**
   ```bash
   docker compose up --build
   ```

3. **Seed sample demo sessions**
   ```bash
   docker compose exec backend python manage.py seed_demo
   ```

4. **Endpoints**
   - Marketplace UI: `http://localhost`
   - Liveness probe: `http://localhost/api/health/`
   - Readiness probe (DB + cache): `http://localhost/api/ready/`
   - OpenAPI / Swagger UI: `http://localhost/api/docs/`

---

## Key API Endpoints

| Method & Path | Description |
| :--- | :--- |
| `GET /api/categories` | Public session categories |
| `GET /api/sessions` | Hybrid search (`q`), filters (`category`, `tag`, `format`, `free=1`, `max_price_paise`, `available=1`, `starts_after`, `starts_before`), nearby (`lat`, `lng`, `radius_km`) |
| `GET /api/sessions/<id>` | Public detail (`meeting_link` unlocked only for host or confirmed booker) |
| `GET /api/sessions/<id>/similar` | Weighted content-based similar-session recommendations |
| `POST /api/sessions/<id>/bookings` | Atomic idempotent seat hold/booking (`Idempotency-Key` required) |
| `POST /api/sessions/<id>/waitlist` | Join waitlist when session is full (`409` while seats available) |
| `GET /api/me/waitlist` | Authenticated user's waitlist entries |
| `POST /api/webhooks/razorpay` | Raw-body HMAC-verified async webhook inbox receipt |

---

## Operational & Reconciliation Commands

```bash
# Audit (and optionally --fix) denormalized Session.seats_taken against active bookings
python manage.py reconcile_seats [--fix]

# Inspect stuck payment-order creations and non-succeeded RefundOperations
python manage.py reconcile_payments

# Inspect or safely reprocess pending/failed WebhookEvent rows
python manage.py reprocess_webhooks [--dry-run]

# Requeue dead-lettered OutboxJob rows after root-cause inspection
python manage.py requeue_dead_letters [--kind <kind>] [--dry-run]
```

---

## Local Verification & CI

```bash
# Backend tests & lint (SQLite default)
cd backend && pytest -v && ruff check config apps tests

# Migration drift check
python manage.py makemigrations --check --dry-run

# Real PostgreSQL concurrency proofs (20-thread last-seat race + overlapping publish)
USE_POSTGRES_TESTS=1 pytest tests/test_concurrency_pg.py -v

# Frontend type-check & production build
cd frontend && npm ci && npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs three jobs on every push and PR:
1. `backend` — Ruff + pytest
2. `backend-postgres` — `postgres:16-alpine` service running `USE_POSTGRES_TESTS=1 pytest -v`
3. `frontend` — `npm ci && npm run build`

Backup & restore verification script: `scripts/backup_db.sh`.
