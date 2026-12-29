#!/bin/sh
set -e

if [ "${1}" = "gunicorn" ]; then
  echo "Applying database migrations..."
  python manage.py migrate --noinput
  python manage.py collectstatic --noinput || true
fi

exec "$@"
