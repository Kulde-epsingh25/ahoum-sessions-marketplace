# Database, Migrations & Data Privacy Documentation

## 1. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
  User ||--o{ OAuthIdentity : has
  User ||--o| PractitionerProfile : extends
  User ||--o{ Session : creates
  User ||--o{ Booking : makes
  User ||--o{ WaitlistEntry : joins
  User ||--o{ Notification : receives
  User ||--o{ PracticeProgress : tracks
  User ||--o{ Conversation : owns
  User ||--o{ GrowthGoal : sets
  User ||--o{ Reflection : writes

  SessionCategory ||--o{ Session : categorizes
  Session }o--o{ SessionTag : tagged_with
  Session ||--o| SessionLocation : located_at
  Session ||--o{ Booking : has
  Session ||--o{ WaitlistEntry : queues

  Booking ||--o{ BookingStatusHistory : audits
  Booking ||--o| Payment : paid_by
  Payment ||--o{ PaymentAttempt : records
  Payment ||--o{ RefundOperation : refunds

  Practice ||--o{ PracticeProgress : measured_by
  Conversation ||--o{ ConversationMessage : contains
```

---

## 2. Core Data Dictionary (Key Tables)

| App | Model / Table | Primary Key | Key Columns & Constraints |
| :--- | :--- | :--- | :--- |
| `accounts` | `User` | UUID | `email` (unique), `name`, `avatar_key`, `avatar_url`, `role` (`user`/`creator`), `is_active` |
| `accounts` | `OAuthIdentity` | UUID | `user` FK, `provider`, `subject` — `UniqueConstraint(provider, subject)` |
| `catalog` | `Session` | UUID | `creator` FK, `title`, `description`, `session_format`, `starts_at`, `ends_at`, `capacity > 0`, `0 <= seats_taken <= capacity`, `ends_at > starts_at`, `price_paise`, `meeting_link` (private), `status` |
| `catalog` | `SessionLocation` | 1:1 Session | `city`, `region`, `country_code`, `latitude`, `longitude` (public venue only) |
| `bookings` | `Booking` | UUID | `user` FK, `session` FK, `status`, `hold_expires_at`, `price_paise` (snapshot), `cutoff_hours` (snapshot), `idempotency_key` — unique `(user, idempotency_key)` & active `(user, session)` |
| `bookings` | `BookingStatusHistory` | UUID | Append-only audit log (`from_status`, `to_status`, `reason`, `created_at`) |
| `bookings` | `WaitlistEntry` | UUID | `session`, `user`, `status` — unique `(session, user)` |
| `payments` | `Payment` | UUID | `booking` 1:1, `razorpay_order_id`, `order_creation_state`, `status` |
| `payments` | `PaymentAttempt` | UUID | Conditional unique `(payment, provider_payment_id)` when non-empty |
| `payments` | `WebhookEvent` | UUID | Raw-body inbox (`event_id`, `event_type`, `status`, `received_at`, `processed_at`) |
| `payments` | `RefundOperation` | UUID | Crash-recoverable refund execution record with lease lock |
| `jobs` | `OutboxJob` | UUID | `kind`, `payload`, `attempts`, `claim_token`, `dead_lettered_at` |
| `practitioners` | `PractitionerProfile` | UUID | `user` 1:1, `headline`, `bio`, `modalities` JSON, `languages` JSON, `years_experience`, `is_verified` (admin-only) |
| `practices` | `Practice` | UUID | `slug` (unique), `title`, `modality`, `intention`, `format`, `duration_minutes`, `instructions` JSON, `config` JSON |
| `practices` | `PracticeProgress` | UUID | Unique `(user, practice)`, `saved`, `completed_count`, `last_completed_at` |
| `companion` | `Conversation` / `ConversationMessage` | UUID | Owner-only chat records (`role`, `content`, `provider`, `safety_flagged`) |
| `growth` | `GrowthGoal` / `Reflection` | UUID | Owner-only private intentions & journal entries |

### PostgreSQL Search Indexes (`catalog.0002_postgres_search_indexes`)
- `idx_session_catalog` B-tree on `(status, starts_at, id)` for stable pagination.
- `idx_session_fts` GIN full-text index (`title` weight `A`, `description` weight `B`).
- `idx_session_title_trgm` & `idx_session_desc_trgm` GIN `pg_trgm` trigram indexes for typo tolerance.

---

## 3. Migrations & Seeding Guide

- PostgreSQL connection options enforce `lock_timeout=5000ms` and `statement_timeout=15000ms` so migrations never hang live traffic indefinitely.
- Migrations run automatically on Docker `backend` container startup (`entrypoint.sh`).
- Check migration drift locally (using SQLite test settings):
  ```bash
  cd backend
  DJANGO_SETTINGS_MODULE=config.settings.test python manage.py makemigrations --check --dry-run
  ```
- **Idempotent Seed Commands:**
  ```bash
  docker compose exec backend python manage.py seed_demo       # Demo creator + 4 live sessions
  docker compose exec backend python manage.py seed_practices  # 5 self-guided starter practices
  ```

---

## 4. Data Privacy, PII & Retention Map

| Data Type | Storage | Access Boundary | User Control |
| :--- | :--- | :--- | :--- |
| Email, name, role | PostgreSQL (`accounts.User`) | Authenticated owner + authorized attendee list (name/email for own session host only) | Edit name anytime (`PATCH /api/me`) |
| Avatar / cover images | MinIO (`session-images`) | Re-encoded via Pillow, served read-only via `/media/` | Replace avatar anytime (`POST /api/me/avatar`) |
| Meeting link | PostgreSQL (`catalog.Session`) | Stripped from public APIs; revealed **only** to host & confirmed bookers | Creator can edit anytime |
| AI Companion chats | PostgreSQL (`companion.*`) | **Strictly owner-only** (creators/practitioners get `404`) | Delete any conversation (`DELETE`) |
| Private reflections & goals | PostgreSQL (`growth.*`) | **Strictly owner-only** (never shared with practitioners) | Delete any reflection/goal (`DELETE`) |
| Journaling scratchpad (`/practices/:slug`) | Browser memory only | Never transmitted to server | Cleared on tab close |
| Refresh tokens | `HttpOnly` cookie + DB blacklist | Never readable by JS | Revoked on logout |
| Backups | `scripts/backup_db.sh` | Local/operator `pg_dump` script | Verify restore regularly |
