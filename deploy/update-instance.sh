#!/usr/bin/env sh
# Deploy a git ref (tag or branch) on this instance: backup, checkout, rebuild, health check.
# Usage: ./deploy/update-instance.sh <tag-or-branch>
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

REF=${1:-}
if [ -z "$REF" ]; then
  echo "Usage: $0 <tag-or-branch>" >&2
  exit 1
fi

if [ ! -f deploy/.env ]; then
  echo "Missing deploy/.env" >&2
  exit 1
fi

echo "==> Backing up database"
./deploy/backup-db.sh "$ROOT_DIR/backups" >/dev/null

echo "==> Fetching origin"
git fetch --tags origin
if git show-ref --verify --quiet "refs/remotes/origin/$REF"; then
  git checkout -B "$REF" "origin/$REF"
else
  git checkout "$REF"
fi

echo "==> Rebuilding and starting containers"
docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build

echo "==> Waiting for backend health"
i=0
while [ "$i" -lt 45 ]; do
  if docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T backend \
      wget -q -O - http://127.0.0.1:3001/health >/dev/null 2>&1; then
    echo "Healthy: $(git describe --tags --always 2>/dev/null || git rev-parse --short HEAD)"
    exit 0
  fi
  i=$((i + 1))
  sleep 2
done

echo "Health check failed; inspect: docker compose -f docker-compose.prod.yml --env-file deploy/.env logs backend" >&2
exit 1
