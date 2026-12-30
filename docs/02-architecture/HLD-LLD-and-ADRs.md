# System Architecture: HLD, LLD & Architecture Decision Records (ADRs)

## 1. High-Level Design (HLD)

```mermaid
flowchart LR
  Browser["React 19 + Vite SPA\n(Client-Side)"] --> Nginx["Nginx Reverse Proxy\n:80 · CSP · Rate Limits"]
  Nginx -->|"/"| Static["Frontend Static Assets"]
  Nginx -->|"/api/"| Django["Django 5.2 + DRF\n(Gunicorn Modular Monolith)"]
  Nginx -->|"/media/"| MinIO["MinIO S3 Storage\n(Read-Only Media)"]

  Django --> PG["PostgreSQL 16\n(Truth · FTS · pg_trgm)"]
  Django --> Redis["Redis 7\n(Throttles · OAuth State)"]
  Django --> MinIO
  Django --> Razorpay["Razorpay Test API\n(Orders · Webhooks · Refunds)"]

  Worker["Outbox Worker\n(run_jobs · SKIP LOCKED)"] --> PG
  Worker --> Razorpay
```

### Container Topology (`docker-compose.yml`)
7 services on a single internal Docker network; **only Nginx exposes port `80` to the host**:
`nginx`, `frontend`, `backend`, `worker`, `db` (`postgres:16-alpine`), `redis` (`redis:7-alpine`), `minio` (`bitnamilegacy/minio:latest`).

---

## 2. Low-Level Design (LLD)

### Global Lock Order
To prevent deadlocks across concurrent bookings, expiries, cancellations, webhooks, and refunds, every transaction acquires locks in one strict order:
```
User → Session → Booking → Payment → RefundOperation
```
No external Razorpay HTTP calls run inside database row locks.

### Booking State Machine (`transition_booking()` in `backend/apps/bookings/services.py`)

```mermaid
stateDiagram-v2
  [*] --> held: Paid session reserved (3m hold)
  [*] --> confirmed: Free session reserved
  held --> confirmed: Payment verified / captured webhook
  held --> expired: Hold TTL elapsed (outbox expiry)
  held --> cancelled: User closed checkout / cancelled
  confirmed --> cancelled: Free booking cancelled
  confirmed --> refund_pending: Paid cancel within cutoff / host cancel
  refund_pending --> refunded: Refund succeeded
```

Every transition is recorded in append-only `BookingStatusHistory`.

### Payment Verification & Async Webhook Sequence

```mermaid
sequenceDiagram
  participant U as User Browser
  participant API as Django DRF
  participant DB as PostgreSQL
  participant RZP as Razorpay
  participant W as Outbox Worker

  U->>API: POST /api/sessions/:id/bookings (Idempotency-Key)
  API->>DB: Lock Session, create Booking(held, 3m)
  API->>RZP: Create Order (outside DB lock)
  API-->>U: Booking + razorpay_order_id + razorpay_key_id
  U->>RZP: Open Checkout (or Dev Test Simulator)
  RZP-->>U: payment_id + signature
  U->>API: POST /api/bookings/:id/verify-payment
  API->>API: Constant-time HMAC verify
  API->>DB: Lock Booking+Payment, transition -> confirmed
  API-->>U: confirmed
  RZP->>API: POST /api/webhooks/razorpay (raw body + signature)
  API->>DB: Verify HMAC, persist WebhookEvent(PENDING) + OutboxJob
  API-->>RZP: 200 OK quickly
  W->>DB: SKIP LOCKED claim_token
  W->>DB: Apply forward-only PaymentAttempt & reconcile Booking
```

---

## 3. Architecture Decision Records (ADRs)

| ADR | Decision | Context & Rationale | Trade-offs Accepted |
| :--- | :--- | :--- | :--- |
| **ADR-001** | Modular Django monolith over microservices | Single deployable backend with clean domain apps (`accounts`, `catalog`, `bookings`, `payments`, `notifications`, `jobs`, `practitioners`, `practices`, `companion`, `growth`). Easier transactions, testing, and Docker demo. | Shared DB schema across apps; horizontal scaling happens at API/worker process level first. |
| **ADR-002** | PostgreSQL as single source of truth | Strong ACID transactions, `SELECT FOR UPDATE`, check constraints, `pg_trgm` fuzzy search, and GIN FTS indexes keep seats/payments exact and search fast without Elasticsearch. | Requires PostgreSQL-specific migration & CI job (`backend-postgres`). |
| **ADR-003** | Redis strictly for ephemeral state | Shared DRF throttling, 5-min OAuth `state`/`nonce`/PKCE, and `/api/ready/` probe. Seats and bookings are never trusted from Redis. | Slight DB read load for catalog; zero risk of cache-caused overselling. |
| **ADR-004** | Async durable webhook inbox + `OutboxJob` | HTTP webhook receipt stores `WebhookEvent` and enqueues a job immediately, surviving worker crashes via `claim_token` leases and jittered backoff. | Eventual reconciliation (~seconds) for out-of-band webhooks. |
| **ADR-005** | Strict `(provider, subject)` OAuth linking | Prevents pre-account-takeover by refusing to auto-link a second OAuth provider based purely on matching email. | A user who registered via Email must sign in via Email, not silently merge with Google. |
| **ADR-006** | Honest AI Companion preview boundary | `apps/companion/services.py` isolates provider calls, enforces crisis guardrails first, and returns clearly labeled `dev_preview` responses when no LLM key is set. | No live generative AI until an operator supplies credentials. |
