#!/bin/sh
# P18: Automated PostgreSQL backup with restore verification into a temporary database.
set -eu

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${1:-./backup_${STAMP}.sql.gz}"

echo "Creating backup: ${BACKUP_FILE}"
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-sessions}" -d "${POSTGRES_DB:-sessions}" | gzip > "${BACKUP_FILE}"

echo "Verifying restore into temporary database..."
docker compose exec -T db createdb -U "${POSTGRES_USER:-sessions}" restore_check
gunzip -c "${BACKUP_FILE}" | docker compose exec -T db psql -U "${POSTGRES_USER:-sessions}" -d restore_check -v ON_ERROR_STOP=1 >/dev/null
docker compose exec -T db psql -U "${POSTGRES_USER:-sessions}" -d restore_check -c "SELECT count(*) FROM catalog_session;"
docker compose exec -T db dropdb -U "${POSTGRES_USER:-sessions}" restore_check
echo "Backup verified successfully: ${BACKUP_FILE}"
