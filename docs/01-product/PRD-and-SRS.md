# Product Requirements Document (PRD) & Software Requirements Specification (SRS)

## 1. Product Requirements Document (PRD)

### Problem Statement
People seeking breathwork, meditation, sound healing, and reflective personal growth often juggle disconnected apps—one for booking live guides, another for self-guided breathing timers, and another for private journaling. At the same time, naive booking prototypes suffer from double-booked last seats, lost payments on crashes, leaked meeting links, and blurred lines between AI tools and real human practitioners.

### Target Personas
| Persona | Goals | Key Flows |
| :--- | :--- | :--- |
| **Seeker (`role=user`)** | Discover relevant practices and human guides, book safely, track private reflections | Browse `/explore`, `/practitioners`, `/practices`; book in `/sessions/:id`; manage bookings/profile in `/dashboard`; reflect in `/companion` & `/growth` |
| **Practitioner / Creator (`role=creator`)** | Present authentic human identity, publish conflict-free live sessions, manage attendees | Edit profile & sessions in `/creator`, upload cover images, track bookings & projected value |
| **Platform Operator** | Keep seats, payments, refunds, and background jobs consistent and auditable | Health/readiness probes, `reconcile_seats`, `reconcile_payments`, `reprocess_webhooks`, `requeue_dead_letters` |

### Product Scope (In Scope vs. Out of Scope)
- **In Scope:**
  - Assignment core: OAuth/JWT auth, RBAC (`user`/`creator`), profile/avatar, public catalog, session detail, atomic booking, active/past dashboards, creator CRUD, Docker Compose, Nginx, `.env.example`.
  - Assignment bonus: Razorpay test checkout + webhooks, MinIO S3 uploads, split Nginx + Redis rate limiting.
  - Ecosystem extensions: `/journey`, `/practitioners` directory (`apps/practitioners`), `/practices` library with interactive breathing timer (`apps/practices`), `/companion` provider-agnostic AI preview with crisis guardrails (`apps/companion`), `/growth` private goals/reflections/timeline (`apps/growth`).
- **Explicitly Out of Scope / Honest Boundaries:**
  - No live LLM API calls without user-supplied credentials (`companion` runs in clearly labeled `dev_preview` mode).
  - No fake ratings, reviews, testimonials, or self-assigned verification badges.
  - Not a medical/therapy service or diagnostic tool.

---

## 2. Software Requirements Specification (SRS)

### Functional Requirements (FR)
- **FR-01 Auth:** Google OAuth 2.0 / OIDC (PKCE + nonce + state), GitHub OAuth 2.0, Email+Password register/login, rotating `HttpOnly` refresh cookie, in-memory access JWT, logout blacklist.
- **FR-02 Roles & Profile:** `user` and `creator` roles; `POST /api/me/become-creator`; `PATCH /api/me` (display name); `POST /api/me/avatar` (MinIO upload).
- **FR-03 Discovery:** Hybrid PostgreSQL FTS + `pg_trgm` fuzzy search, category/tag/format/price/date/nearby filters, weighted similar-session recommendations.
- **FR-04 Bookings:** Atomic seat hold (3 min) with `Idempotency-Key`, price/cutoff snapshots, waitlist when full, `.ics` calendar export, cancellation & refund rules.
- **FR-05 Payments:** Razorpay order creation, HMAC-SHA256 verification, durable async `WebhookEvent` inbox, crash-recoverable `RefundOperation`, clearly labeled local dev simulator.
- **FR-06 Privacy:** `meeting_link` hidden from public endpoints; `Conversation`, `Reflection`, and `GrowthGoal` strictly owner-only (never exposed to practitioners).
- **FR-07 Creator & Practitioner:** Session CRUD, overlap prevention, image upload, attendee list, `PractitionerProfile` (`is_verified` strictly admin-only).
- **FR-08 Self-Guided Practices:** Filterable library (`breathwork`, `meditation`, `journaling`, `reflection`), interactive breathing timer, save/complete progress tracking.
- **FR-09 AI Companion:** Owner-only chat history, delete control, explicit AI identity, crisis-keyword safety escalation (`14416` Tele-MANAS / `1800-599-0019` / `findahelpline.com`).

### Non-Functional Requirements (NFR)
- **Consistency & Concurrency:** Zero oversold seats under concurrent requests (PostgreSQL row locking + `chk_session_seats_bounds` DB constraint).
- **Security:** `lock_timeout=5s`, `statement_timeout=15s`, strict `(provider, subject)` OAuth linking, CSP headers in Nginx, HMAC constant-time comparison, Pillow image re-encoding (5 MB cap).
- **Accessibility:** WCAG AA contrast (`>= 4.5:1` normal text), `44px` minimum touch targets, keyboard focus rings, `prefers-reduced-motion` support.
- **Performance & Reliability:** Redis-backed shared DRF throttling, `SKIP LOCKED` transactional outbox worker with jittered exponential backoff and dead-lettering, `/api/health/` & `/api/ready/`.

---

## 3. User Stories & Acceptance Criteria

| ID | Story | Acceptance Criteria |
| :--- | :--- | :--- |
| US-01 | As a Seeker, I can sign in with OAuth or email | Access JWT stays in memory; refresh cookie is `HttpOnly`; second provider with same email is rejected (no takeover) |
| US-02 | As a Seeker, I can book the last seat safely | Only 1 of 20 concurrent requests wins; others get `409`; duplicate `Idempotency-Key` returns existing booking |
| US-03 | As a Seeker, I can pay without getting stuck | Modal shows `Review → Pay → Confirmed`, exact refund cutoff date/time, calm hold ring; closing modal releases seat |
| US-04 | As a Seeker, I keep private reflections private | Another user or creator receives `404` on `/api/companion/conversations/<id>` and `/api/growth/reflections/<id>` |
| US-05 | As a Creator, I cannot self-verify or double-book | `is_verified: true` in `PATCH /api/me/practitioner-profile` is ignored; overlapping published sessions are rejected |
| US-06 | As a Seeker, I can practice offline-safe breathing | `/practices/box-breathing-reset` runs smooth Start/Pause/Reset timer honoring `prefers-reduced-motion` |
