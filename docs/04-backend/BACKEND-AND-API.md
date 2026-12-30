# Backend & API Documentation

Interactive OpenAPI / Swagger UI (served live when running): **`http://localhost/api/docs/`** (schema at `/api/schema/`).

---

## 1. REST API Reference

### Health & Observability
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/health/` | Public | Liveness probe (DB connectivity) |
| `GET /api/ready/` | Public | Readiness probe (DB + Redis cache) |

### Accounts & Auth (`apps/accounts`)
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/auth/google/start` | Public | Redirects to Google OAuth 2.0 with `state`, `nonce`, and PKCE |
| `GET /api/auth/google/callback` | Public | Validates ID token, links strictly by `(google, sub)`, sets `HttpOnly` refresh cookie |
| `GET /api/auth/github/start` | Public | Redirects to GitHub OAuth with `state` |
| `GET /api/auth/github/callback` | Public | Fetches verified primary email, links strictly by `(github, sub)` |
| `POST /api/auth/register` | Public | Email + password registration |
| `POST /api/auth/login` | Public | Email + password login |
| `POST /api/auth/refresh` | Cookie | Rotates `HttpOnly` refresh cookie & returns new access JWT |
| `POST /api/auth/logout` | Auth | Blacklists refresh token & clears cookie |
| `POST /api/auth/dev-login` | Public (Dev only) | Enabled only when `ALLOW_DEV_LOGIN=1` |
| `GET / PATCH /api/me` | Auth | View or update own profile (`name`) |
| `POST /api/me/avatar` | Auth | Upload avatar image (Pillow re-encoded, <= 5 MB, stored in MinIO) |
| `POST /api/me/become-creator` | Auth | Upgrade account role to `creator` |

### Catalog & Creator Sessions (`apps/catalog`)
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/categories` | Public | List session categories |
| `GET /api/sessions` | Public | Hybrid search (`q`), filters (`category`, `tag`, `format`, `free=1`, `max_price_paise`, `available=1`, `starts_after`, `starts_before`), nearby (`lat`, `lng`, `radius_km`) |
| `GET /api/sessions/<id>` | Public | Public detail (`meeting_link` omitted unless owner or confirmed booker) |
| `GET /api/sessions/<id>/similar` | Public | Weighted similar-session recommendations |
| `GET / POST /api/creator/sessions` | `creator` | List or create own draft sessions |
| `GET / PATCH /api/creator/sessions/<id>` | `creator` (owner) | Read or edit own session |
| `POST /api/creator/sessions/<id>/publish` | `creator` (owner) | Publish session (overlap-checked under creator row lock) |
| `POST /api/creator/sessions/<id>/cancel` | `creator` (owner) | Cancel session & enqueue refund jobs |
| `POST /api/creator/sessions/<id>/image` | `creator` (owner) | Upload cover image to MinIO |
| `GET /api/creator/sessions/<id>/bookings` | `creator` (owner) | View attendees for own session |

### Bookings, Payments & Notifications (`apps/bookings`, `apps/payments`, `apps/notifications`)
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `POST /api/sessions/<id>/bookings` | Auth | Atomic seat hold (`Idempotency-Key` header required) |
| `POST /api/sessions/<id>/waitlist` | Auth | Join waitlist when full (`409` if seats available) |
| `GET /api/me/waitlist` | Auth | Own waitlist entries |
| `GET /api/bookings?when=active\|past` | Auth | Own bookings |
| `POST /api/bookings/<id>/cancel` | Auth | Cancel booking / release hold / initiate refund if eligible |
| `POST /api/bookings/<id>/verify-payment` | Auth | Constant-time HMAC verification & booking confirmation |
| `GET /api/bookings/<id>/calendar.ics` | Auth | Download `.ics` calendar invite (confirmed bookings only) |
| `POST /api/webhooks/razorpay` | HMAC | Raw-body signature-verified async webhook inbox receipt |
| `GET /api/me/notifications` | Auth | Own persistent notifications |
| `POST /api/me/notifications/<id>/read` | Auth | Mark notification read |

### Ecosystem Modules (`apps/practitioners`, `apps/practices`, `apps/companion`, `apps/growth`)
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/practitioners` | Public | List creators (`q`, `modality`, `language`) |
| `GET /api/practitioners/<user_id>` | Public | Practitioner detail + upcoming published sessions |
| `GET / PUT / PATCH /api/me/practitioner-profile` | `creator` | Edit own profile (`is_verified` strictly read-only) |
| `GET /api/practices` | Public | List self-guided practices (`q`, `modality`, `intention`) |
| `GET /api/practices/<slug>` | Public | Practice detail + user progress when signed in |
| `POST /api/practices/<slug>/save` | Auth | Toggle saved state |
| `POST /api/practices/<slug>/complete` | Auth | Increment completion count & timestamp |
| `GET / POST /api/companion/conversations` | Auth | List or create own AI Companion conversations |
| `GET / DELETE /api/companion/conversations/<id>` | Auth (owner) | Read or delete own conversation |
| `POST /api/companion/conversations/<id>/messages` | Auth (owner) | Append message + crisis check + `dev_preview` reply |
| `GET / POST /api/growth/goals` | Auth | List or create own goals |
| `PATCH / DELETE /api/growth/goals/<id>` | Auth (owner) | Archive/restore or delete goal |
| `GET / POST /api/growth/reflections` | Auth | List or create private reflections |
| `DELETE /api/growth/reflections/<id>` | Auth (owner) | Delete private reflection |
| `GET /api/growth/timeline` | Auth | Unified chronological feed (reflections, practices, sessions) |

---

## 2. Authentication, Security & Rate Limiting
- **JWT Lifecycle:** Short-lived access JWT kept in JS memory only + rotating `HttpOnly` refresh cookie (`rest_framework_simplejwt.token_blacklist`).
- **OAuth Hardening:** PKCE (`S256`) + `nonce` + `state` stored in Redis (5-min TTL); strict `(provider, subject)` identity lookup prevents account takeover via email auto-linking.
- **Webhook Verification:** Raw request bytes verified via `hmac.compare_digest` against `RAZORPAY_WEBHOOK_SECRET` before parsing or processing.
- **Rate Limiting:** Nginx defines split zones (`auth_limit`, `booking_limit`, `search_limit`, `api_limit`) + `limit_conn conn_per_ip 30`, layered with Redis-backed DRF throttles.
- **AI Safety Boundary:** `apps/companion/services.py` checks crisis keywords before generating replies and returns helpline escalation (`14416` / `1800-599-0019` / `findahelpline.com`) with `safety_flagged=True`.

---

## 3. Background Jobs & Outbox Worker (`apps/jobs`)
- **Runner:** `python manage.py run_jobs` runs in the dedicated `worker` Docker container.
- **Concurrency:** Uses `SELECT ... FOR UPDATE SKIP LOCKED` with UUID `claim_token` leases and `SIGTERM` graceful drain.
- **Retry Policy:** Bounded exponential backoff with jitter; failed jobs reaching `MAX_ATTEMPTS` move to dead-letter state (`dead_lettered_at`).
- **Key Job Kinds:** Expired booking hold cleanup, async Razorpay webhook processing (`process_webhook`), crash-recoverable refund execution (`RefundOperation`), and notification dispatch.
- **Reconciliation Commands:** `reconcile_seats`, `reconcile_payments`, `reprocess_webhooks`, `requeue_dead_letters`.
