# DevOps, Testing Strategy & Incident Runbooks

## 1. CI/CD Pipeline (`.github/workflows/ci.yml`)

Every push and pull request runs **three automated jobs**:
1. **`backend`** — `ruff check config apps tests` + `pytest -v` (SQLite).
2. **`backend-postgres`** — Spins up `postgres:16-alpine` service container and runs `USE_POSTGRES_TESTS=1 pytest -v` (verifies real `SELECT FOR UPDATE` last-seat race and overlapping session publish serialization).
3. **`frontend`** — `npm ci && npm run build` (`tsc -b && vite build`).

---

## 2. Testing Strategy & Verified Results

| Layer | Command | Latest Verified Result |
| :--- | :--- | :--- |
| Backend unit & integration tests | `cd backend && pytest -v` | **22 passed, 2 skipped (PG-only concurrency), 0 failed** |
| Backend lint | `cd backend && ruff check config apps tests` | **All checks passed!** |
| Frontend type-check & bundle | `cd frontend && npm run build` | **0 errors** (`dist/assets/index-70z7WbRd.js`) |
| Live Docker Compose stack | `docker compose up --build -d` | **7/7 containers healthy**, `/api/health/` & `/api/ready/` → `200` |
| Live Browser QA (1280px & 360px) | Chrome walkthrough across `/`, `/practitioners`, `/practices`, `/practices/box-breathing-reset`, `/companion`, `/growth` | **0 broken images, 0 horizontal page overflow, 0 JS crashes** |

---

## 3. Environment & Deployment Checklist

- **Required in production (`config.settings.prod`):**
  - Strong `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=0`, `ALLOW_DEV_LOGIN=0`, exact `DJANGO_ALLOWED_HOSTS` & `APP_ORIGIN`
  - `REDIS_URL` (enforced on boot in prod)
  - Strong `POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD`, `S3_SECRET_KEY`
  - Live/test `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **Backup & Restore:** Run `scripts/backup_db.sh` on a schedule and periodically restore into a scratch DB to verify integrity.
- **Rollback:** Roll back to the previous git tag/commit and re-run `docker compose up --build -d` (expand-contract migrations preferred before destructive column drops).

---

## 4. Incident Runbooks

### A. Seat count looks out of sync (`Session.seats_taken`)
```bash
docker compose exec backend python manage.py reconcile_seats          # Audit only
docker compose exec backend python manage.py reconcile_seats --fix    # Repair safely
```

### B. Payment succeeded in Razorpay, booking still `held` or refund pending
```bash
docker compose exec backend python manage.py reconcile_payments
docker compose exec backend python manage.py reprocess_webhooks --dry-run
docker compose exec backend python manage.py reprocess_webhooks
```

### C. Dead-lettered background jobs piling up
```bash
docker compose exec backend python manage.py requeue_dead_letters --dry-run
# After fixing the root cause:
docker compose exec backend python manage.py requeue_dead_letters --kind <kind>
```

### D. `502 Bad Gateway` or `not_ready` on `/api/ready/`
1. Check container health: `docker compose ps`
2. Tail backend/worker logs: `docker compose logs --tail=100 backend worker nginx`
3. Verify Postgres & Redis respond: `curl http://localhost/api/ready/`
4. Restart the affected service: `docker compose restart backend`
