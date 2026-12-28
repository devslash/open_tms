#!/usr/bin/env sh
# One-shot update for a Fleetexia instance.
# Usage:
#   ./deploy/update-instance.sh v1.2.3                  # build on server (default)
#   ./deploy/update-instance.sh --pull v1.2.3           # pull prebuilt GHCR images (fast/light)
#   ./deploy/update-instance.sh --skip-backup v1.2.3
#
# --pull mode expects BACKEND_IMAGE/FRONTEND_IMAGE to be set in deploy/.env (GHCR).
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

SKIP_BACKUP=0
PULL_MODE=0
REF=""
for arg in "$@"; do
  case "$arg" in
    --skip-backup) SKIP_BACKUP=1 ;;
    --pull) PULL_MODE=1 ;;
    -h|--help)
      echo "Usage: $0 [--skip-backup] [--pull] <tag-or-branch>"
      exit 0
      ;;
    *) REF="$arg" ;;
  esac
done

if [ -z "$REF" ]; then
  echo "Usage: $0 [--skip-backup] [--pull] <tag-or-branch>" >&2
  exit 1
fi

if [ ! -f deploy/.env ]; then
  echo "Missing deploy/.env. Copy deploy/.env.example and configure it first." >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required." >&2
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose v2 (docker compose) is required." >&2
  exit 1
fi

PREV_REF=$(git describe --tags --always 2>/dev/null || git rev-parse --short HEAD 2>/dev/null || echo "unknown")
echo "==> Current version: $PREV_REF"
echo "==> Target version:  $REF"
echo "==> Mode:            $([ "$PULL_MODE" -eq 1 ] && echo pull-prebuilt || echo build-local)"

echo "==> Preflight checks"
PREFLIGHT_ARGS="--ref $REF"
if [ "$PULL_MODE" -eq 1 ]; then PREFLIGHT_ARGS="$PREFLIGHT_ARGS --pull"; fi
# shellcheck disable=SC2086
./deploy/preflight-instance.sh $PREFLIGHT_ARGS

if [ "$SKIP_BACKUP" -ne 1 ]; then
  echo "==> Backing up database"
  ./deploy/backup-db.sh "$ROOT_DIR/backups"
else
  echo "==> Skipping backup (--skip-backup)"
  echo "WARN: update without backup is risky." >&2
fi

echo "==> Fetching origin"
git fetch --tags origin
if git show-ref --verify --quiet "refs/remotes/origin/$REF"; then
  git checkout -B "$REF" "origin/$REF"
else
  git checkout "$REF"
fi

if [ "$PULL_MODE" -eq 1 ]; then
  echo "==> Setting IMAGE_TAG=$REF in deploy/.env"
  tmp="deploy/.env.tmp"
  awk -v v="$REF" 'BEGIN{done=0} /^IMAGE_TAG=/{print "IMAGE_TAG="v; done=1; next} {print} END{if(!done) print "IMAGE_TAG="v}' deploy/.env > "$tmp"
  mv "$tmp" deploy/.env
  echo "==> Pulling prebuilt images"
  docker compose -f docker-compose.prod.yml --env-file deploy/.env pull backend worker frontend
  echo "==> Starting containers"
  docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --remove-orphans
else
  echo "==> Building and starting containers"
  docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build --remove-orphans
fi

echo "==> Waiting for backend health"
i=0
while [ "$i" -lt 60 ]; do
  if docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T backend \
      wget -q -O - http://127.0.0.1:3001/health >/dev/null 2>&1; then
    break
  fi
  i=$((i + 1))
  sleep 2
  if [ "$i" -ge 60 ]; then
    echo "Backend health check failed." >&2
    echo "Inspect: docker compose -f docker-compose.prod.yml --env-file deploy/.env logs --tail=200 backend worker" >&2
    echo "Rollback: ./deploy/update-instance.sh --pull $PREV_REF (or restore the backup)" >&2
    exit 1
  fi
done

echo "==> Checking worker is running (not crash-looping)"
i=0
while [ "$i" -lt 15 ]; do
  STATE=$(docker inspect -f '{{.State.Status}}' "$(docker compose -f docker-compose.prod.yml --env-file deploy/.env ps -q worker)" 2>/dev/null || echo "missing")
  RESTARTS=$(docker inspect -f '{{.RestartCount}}' "$(docker compose -f docker-compose.prod.yml --env-file deploy/.env ps -q worker)" 2>/dev/null || echo "0")
  if [ "$STATE" = "running" ] && [ "$RESTARTS" -eq 0 ]; then
    break
  fi
  if [ "$STATE" = "exited" ] || [ "$STATE" = "restarting" ]; then
    echo "Worker is $STATE (restarts: $RESTARTS)." >&2
    echo "Inspect: docker compose -f docker-compose.prod.yml --env-file deploy/.env logs --tail=100 worker" >&2
    exit 1
  fi
  i=$((i + 1))
  sleep 2
done

WORKER_ID=$(docker compose -f docker-compose.prod.yml --env-file deploy/.env ps -q worker)
if [ "$(docker inspect -f '{{.State.Status}}' "$WORKER_ID" 2>/dev/null)" != "running" ]; then
  echo "Worker is not running after update." >&2
  echo "Inspect: docker compose -f docker-compose.prod.yml --env-file deploy/.env logs --tail=100 worker" >&2
  exit 1
fi

NEW_REF=$(git describe --tags --always 2>/dev/null || git rev-parse --short HEAD)
echo "==> Healthy: $NEW_REF (backend + worker)"
echo "==> Update complete. Previous version: $PREV_REF"
exit 0

echo "Health check failed." >&2
echo "Inspect: docker compose -f docker-compose.prod.yml --env-file deploy/.env logs --tail=200 backend worker" >&2
echo "Rollback: git checkout $PREV_REF && docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build" >&2
exit 1
