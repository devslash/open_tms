#!/usr/bin/env sh
# Quick status/health report for a Fleetexia instance.
# Usage: ./deploy/status-instance.sh
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

if [ ! -f deploy/.env ]; then
  echo "Missing deploy/.env" >&2
  exit 1
fi

echo "==> Git ref"
git describe --tags --always 2>/dev/null || git rev-parse --short HEAD 2>/dev/null || true

echo ""
echo "==> Containers"
docker compose -f docker-compose.prod.yml --env-file deploy/.env ps

echo ""
echo "==> Backend health"
docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T backend \
  wget -q -O - http://127.0.0.1:3001/health 2>/dev/null || echo '{"status":"unreachable"}'

echo ""
echo "==> Backend readiness"
docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T backend \
  wget -q -O - http://127.0.0.1:3001/ready 2>/dev/null || echo '{"status":"unreachable"}'

echo ""
echo "==> Recent backend/worker logs (last 20 lines each)"
docker compose -f docker-compose.prod.yml --env-file deploy/.env logs --tail=20 backend worker || true
