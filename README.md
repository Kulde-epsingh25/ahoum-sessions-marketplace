# Ahoum — Sessions Marketplace & Personal Growth Ecosystem

Full-stack web application built with **React 19 + Vite 6 + TypeScript + Tailwind CSS**, **Django 5.2 LTS + DRF**, **PostgreSQL 16**, **Redis 7**, **MinIO (S3-compatible)**, and **Nginx** — orchestrated with a single `docker compose up --build` command.

> Built for the **Ahoum SpiritualTech Full-Stack Developer Intern Assignment** (`ASSIGNMENT.md`), preserving every core & bonus requirement while extending the platform into a 4-pillar ecosystem: **Human Practitioners**, **Guided Practices**, **AI Companion (Preview)**, and **My Growth**.

---

## Documentation Index

| Layer | Document | Contents |
| :--- | :--- | :--- |
| **1. Product & Planning** | [PRD-and-SRS.md](docs/01-product/PRD-and-SRS.md) | Personas, scope, functional & non-functional requirements, user stories & acceptance criteria |
| **2. Architecture** | [HLD-LLD-and-ADRs.md](docs/02-architecture/HLD-LLD-and-ADRs.md) | System HLD diagram, booking state machine, payment/OAuth sequence diagrams, global lock order, 6 ADRs |
| **3. Frontend** | [FRONTEND-GUIDE.md](docs/03-frontend/FRONTEND-GUIDE.md) | Semantic design tokens & WCAG contrast, components, routing, React Query state, build guide |
| **4. Backend & API** | [BACKEND-AND-API.md](docs/04-backend/BACKEND-AND-API.md) | Complete REST API reference, OAuth/JWT/RBAC security, webhooks, outbox worker & retries |
| **5. Database** | [DATABASE-AND-PRIVACY.md](docs/05-database/DATABASE-AND-PRIVACY.md) | Mermaid ERD, data dictionary, migration/seeding guides, PII & data privacy map |
| **6. DevOps & QA** | [DEVOPS-QA-AND-RUNBOOKS.md](docs/06-devops/DEVOPS-QA-AND-RUNBOOKS.md) | Docker & CI/CD pipeline, testing strategy & verified results, incident runbooks |
| **7. User & Release** | [USER-GUIDE-AND-CHANGELOG.md](docs/07-release/USER-GUIDE-AND-CHANGELOG.md) | User & Creator walkthroughs, FAQ, and versioned changelog |

Interactive OpenAPI / Swagger UI (when running): **`http://localhost/api/docs/`**

---

## Quick Start (Docker Compose)

### Prerequisites
- Docker Desktop / Docker Engine with Compose v2+
- Git

### 1. Clone & configure environment
```bash
git clone https://github.com/Kulde-epsingh25/ahoum-sessions-marketplace.git
cd ahoum-sessions-marketplace
cp .env.example .env
```
Set a strong `DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, and `MINIO_ROOT_PASSWORD` in `.env`.
*(Google/GitHub OAuth and Razorpay keys are optional for local demo boot — see below.)*

### 2. Start all 7 containers
```bash
docker compose up --build -d
```

### 3. Seed demo sessions & guided practices
```bash
docker compose exec backend python manage.py seed_demo
docker compose exec backend python manage.py seed_practices
```

### 4. Access the running stack
- **Application UI:** `http://localhost`
- **Explore Catalog:** `http://localhost/explore`
- **Human Practitioners:** `http://localhost/practitioners`
- **Guided Practices:** `http://localhost/practices`
- **AI Companion (Preview):** `http://localhost/companion`
- **My Growth:** `http://localhost/growth`
- **Liveness Probe:** `http://localhost/api/health/`
- **Readiness Probe (DB + Redis):** `http://localhost/api/ready/`
- **OpenAPI / Swagger UI:** `http://localhost/api/docs/`

---

## OAuth Client Setup Instructions

The backend implements **Google OAuth 2.0 / OIDC (with state, nonce & PKCE)** and **GitHub OAuth 2.0** with strict `(provider, subject)` identity linking (never auto-linking by email).

### Google OAuth
1. Open [Google Cloud Console](https://console.cloud.google.com/) and create/select a project.
2. Go to **APIs & Services → OAuth consent screen**, select **External**, fill app name & support email, and add your test Gmail under **Test users**.
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID** (Web application):
   - **Authorized JavaScript origins:** `http://localhost`
   - **Authorized redirect URIs:** `http://localhost/api/auth/google/callback`
4. Add to your local `.env`:
   ```env
   GOOGLE_CLIENT_ID=<your-google-client-id>
   GOOGLE_CLIENT_SECRET=<your-google-client-secret>
   GOOGLE_REDIRECT_URI=http://localhost/api/auth/google/callback
   ```

### GitHub OAuth
1. Open [GitHub Developer Settings → OAuth Apps](https://github.com/settings/developers) → **New OAuth App**.
2. Set:
   - **Homepage URL:** `http://localhost`
   - **Authorization callback URL:** `http://localhost/api/auth/github/callback`
3. Generate a client secret and add to your local `.env`:
   ```env
   GITHUB_CLIENT_ID=<your-github-client-id>
   GITHUB_CLIENT_SECRET=<your-github-client-secret>
   GITHUB_REDIRECT_URI=http://localhost/api/auth/github/callback
   ```

Restart the backend container after updating `.env`:
```bash
docker compose up -d backend
```

> **Evaluating without OAuth / Razorpay keys?** Set `ALLOW_DEV_LOGIN=1` (default in `.env.example` with `DJANGO_DEBUG=1`) to sign in immediately via **Email/Password** or the **Dev Shortcut** on `/auth/done`, and complete paid bookings using the clearly labeled **Local Dev Test Payment Simulator** inside the 3-step checkout modal.

---

## Example Demo Flow

1. **Sign In:** Open `http://localhost/auth/done`. Sign in via Google, GitHub, Email/Password registration, or the Dev Shortcut.
2. **Browse & Filter:** Visit `/explore` to test hybrid search (`q=brethwrk` catches typos via `pg_trgm`), category chips, format, and free-only filters.
3. **Become a Creator & Publish a Session:**
   - Open `/dashboard` → click **Become a Creator**.
   - Open `/creator` → fill out the **Public Practitioner Profile** (headline, bio, modalities, languages) and create a draft session, upload a cover image (MinIO), and click **Publish**.
4. **Book a Session & Unlock Meeting Link:**
   - Sign in as a regular User (or pick another published session).
   - Open `/sessions/<id>` → notice the meeting link area is locked.
   - Click **Book Now** → review the **3-step Checkout Modal** (`Review → Pay → Confirmed`) showing the price, exact refund cutoff date/time, and calm 3-minute seat-hold countdown ring.
   - Complete Razorpay Test Mode (or Local Dev Test Payment Simulator) → wait for backend confirmation → download the **Calendar (.ics)** invite or click **View booking**.
   - Verify the private **meeting link** is now unlocked in `/dashboard` and a confirmation notification appears in the navbar bell.
5. **Explore the Ecosystem:**
   - Visit `/practitioners` to see the creator profile and upcoming sessions.
   - Visit `/practices/box-breathing-reset` to try the interactive breathing timer and mark a practice complete.
   - Visit `/companion` for the clearly labeled AI Companion preview & safety guardrails.
   - Visit `/growth` to save a private reflection/goal and see the unified chronological timeline.

---

## Operational Commands & Local Verification

```bash
# Audit (and optionally --fix) denormalized Session.seats_taken
docker compose exec backend python manage.py reconcile_seats [--fix]

# Inspect stuck payment orders / non-succeeded RefundOperations
docker compose exec backend python manage.py reconcile_payments

# Safely reprocess pending/failed WebhookEvent rows
docker compose exec backend python manage.py reprocess_webhooks [--dry-run]

# Requeue dead-lettered OutboxJob rows
docker compose exec backend python manage.py requeue_dead_letters [--kind <kind>] [--dry-run]

# Local backend tests & lint (SQLite default)
cd backend && pytest -v && ruff check config apps tests

# Real PostgreSQL concurrency tests
USE_POSTGRES_TESTS=1 pytest tests/test_concurrency_pg.py -v

# Frontend type-check & production build
cd frontend && npm ci && npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs `backend` (Ruff + pytest), `backend-postgres` (`postgres:16-alpine` concurrency tests), and `frontend` (`npm ci && npm run build`) on every push and PR.
