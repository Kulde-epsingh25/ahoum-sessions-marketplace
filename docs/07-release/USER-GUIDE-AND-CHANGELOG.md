# User Guide, FAQ & Changelog

## 1. User Guide (Seekers)

- **Explore live sessions (`/explore`):** Search by keyword (typo-tolerant), filter by category, format (`Online`, `In Person`, `Hybrid`), or `Free only`.
- **Meet human practitioners (`/practitioners`):** Browse real guides, their modalities, languages, and upcoming scheduled sessions. Every human profile is clearly labeled **Human-led** (verification badges appear only when verified by an administrator).
- **Book safely (`/sessions/:id` → 3-step Checkout):**
  1. **Review:** Check price, exact full-refund cutoff date/time, and the 3-minute seat-hold countdown ring.
  2. **Pay:** Complete Razorpay Checkout (or Local Dev Test Payment Simulator). Closing the modal releases your seat hold immediately.
  3. **Confirmed:** After server verification, download your **Calendar (.ics)** invite and open your unlocked private meeting link in `/dashboard`.
- **Self-guided practices (`/practices`):** Filter by modality or intention, run the interactive breathing timer (`Start / Pause / Reset`), save favorites, and mark sessions complete.
- **AI Companion (`/companion`) & My Growth (`/growth`):** Use the clearly labeled AI reflection preview (never a substitute for therapy or medical care) and keep private reflections and goals in your personal timeline.

## 2. Creator / Practitioner Guide (`/creator`)

1. Sign in and open `/dashboard` → click **Become a Creator**.
2. Open `/creator` and fill in your **Public Practitioner Profile** (headline, bio, modalities, languages, years of experience).
3. Draft a session (title, description, format, start/end time, capacity, price in rupees, private meeting link), upload a cover image, and click **Publish**.
4. Track attendees and projected value in real time.

## 3. Frequently Asked Questions

- **Why is there a 3-minute hold during checkout?** To prevent someone from losing their seat mid-payment while ensuring abandoned checkouts return seats promptly to others.
- **Can a practitioner see my AI chats or journal reflections?** No. Both are strictly owner-only in the backend and return `404` to everyone else.
- **What happens if a session is full?** Click **Join waitlist** to queue for the session.

---

## 4. Changelog

### v2.0.0 — Ecosystem Transformation & Visual Audit (2026-12-30)
- **Added** 4-pillar homepage (`/`), `Your Journey` hub (`/journey`), and animated editorial hero backdrop with concentric breath rings & newly generated pillar imagery.
- **Added** `apps/practitioners` (`/practitioners`, `/practitioners/:id`, Creator Studio `PractitionerProfileCard`).
- **Added** `apps/practices` (`/practices`, `/practices/:slug`, `seed_practices`, interactive breathing timer).
- **Added** `apps/companion` (`/companion` owner-only chat, crisis safety guardrails, honest `dev_preview` boundary).
- **Added** `apps/growth` (`/growth` private goals, reflections, unified chronological timeline).
- **Upgraded** `PaymentModal` to 3-step `Review → Pay → Confirmed` with exact refund cutoff, hold ring, polling, and `.ics` export.
- **Fixed** WCAG AA contrast (`#8E5E46` deep clay, `#6E695F` muted text, accessible disabled button states), streamlined 4-link frosted glass navbar, visible **Change photo** avatar upload button, and GitHub OAuth button visibility on `/auth/done`.
- **Added** complete 7-layer documentation suite under `docs/` and updated `README.md` with OAuth setup & demo flow.

### v1.0.0 — Sessions Marketplace Foundation
- Multi-container Docker Compose stack (React 19 + Django 5.2 + PostgreSQL 16 + Redis 7 + MinIO + Outbox Worker + Nginx).
- Google & GitHub OAuth, Email+Password auth, rotating `HttpOnly` refresh JWTs, RBAC.
- Atomic bookings, hybrid FTS + `pg_trgm` search, Razorpay test payments + async webhook inbox + `RefundOperation` recovery, CI workflows.
