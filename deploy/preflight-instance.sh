#!/usr/bin/env sh
# Preflight checks before updating a Fleetexia instance.
# Usage:
#   ./deploy/preflight-instance.sh [--pull] [--ref v1.2.3]
# Exit non-zero on blocking issues.
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

PULL_MODE=0
REF=""
for arg in "$@"; do
  case "$arg" in
    --pull) PULL_MODE=1 ;;
    --ref) shift_next=1 ;;
    -h|--help)
      echo "Usage: $0 [--pull] [--ref <tag-or-branch>]"
      exit 0
      ;;
    *)
      if [ "${shift_next:-0}" = "1" ]; then
        REF="$arg"
        shift_next=0
      else
        REF="$arg"
      fi
      ;;
  esac
done

FAIL=0
warn() { echo "WARN: $*" >&2; }
fail() { echo "FAIL: $*" >&2; FAIL=1; }
ok() { echo "OK:   $*"; }

echo "==> Preflight checks"

if command -v docker >/dev/null 2>&1; then ok "docker installed"; else fail "docker not installed"; fi
if docker compose version >/dev/null 2>&1; then ok "docker compose v2 available"; else fail "docker compose v2 not available"; fi

if [ -f deploy/.env ]; then
  ok "deploy/.env present"
else
  fail "deploy/.env missing"
fi

# Required secrets/config (basic presence check; app does strict validation in prod).
if [ -f deploy/.env ]; then
  for key in POSTGRES_PASSWORD JWT_SECRET CREDENTIALS_ENCRYPTION_KEY PUBLIC_URL CORS_ORIGINS VITE_API_URL; do
    val=$(grep -E "^${key}=" deploy/.env | tail -n1 | cut -d= -f2- || true)
    if [ -z "$val" ]; then
      fail "$key is empty in deploy/.env"
    else
      ok "$key set"
    fi
  done

  BUILD_PROFILE_VAL=$(grep -E '^BUILD_PROFILE=' deploy/.env | tail -n1 | cut -d= -f2- || true)
  if [ -z "$BUILD_PROFILE_VAL" ]; then
    warn "BUILD_PROFILE missing (default is client at build time). Set BUILD_PROFILE=client for customer instances."
  elif [ "$BUILD_PROFILE_VAL" = "demo" ]; then
    warn "BUILD_PROFILE=demo (demo seed/tools enabled in image build). Use client for real customer instances."
  elif [ "$BUILD_PROFILE_VAL" = "client" ]; then
    ok "BUILD_PROFILE=client"
  else
    warn "BUILD_PROFILE='$BUILD_PROFILE_VAL' is unexpected (expected client or demo)"
  fi
fi

# Git state
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  if [ -z "$(git status --porcelain --untracked-files=no)" ]; then
    ok "git working tree clean (tracked files)"
  else
    warn "git working tree has local tracked changes; update script may fail on checkout"
  fi
fi

if [ -n "$REF" ]; then
  git fetch --tags origin >/dev/null 2>&1 || warn "could not fetch origin tags (offline?)"
  if git show-ref --verify --quiet "refs/remotes/origin/$REF" || git rev-parse --verify -q "$REF^{commit}" >/dev/null 2>&1; then
    ok "target ref exists: $REF"
  else
    fail "target ref not found: $REF"
  fi
fi

# Disk space (need at least ~2GB free on Docker data/root)
FREE_KB=$(df -Pk . | awk 'NR==2 {print $4}')
if [ -n "$FREE_KB" ] && [ "$FREE_KB" -lt 2097152 ]; then
  warn "low disk space: $(df -h . | awk 'NR==2 {print $4}') free"
else
  ok "disk space looks sufficient"
fi

# Running stack checks (if already installed)
if docker compose -f docker-compose.prod.yml --env-file deploy/.env ps >/dev/null 2>&1; then
  if docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T db sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >/dev/null 2>&1; then
    ok "database reachable"
  else
    fail "database not reachable"
  fi

  if docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T backend wget -q -O - http://127.0.0.1:3001/health >/dev/null 2>&1; then
    ok "backend healthy"
  else
    warn "backend not healthy right now (update may still be needed)"
  fi

  # Show pending migrations status (informational).
  echo "==> Migration status (informational)"
  docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T backend \
    npx --no-install prisma migrate status --schema=./prisma/schema 2>&1 | tail -n 20 || warn "could not read migration status"
fi

# Pull mode checks
if [ "$PULL_MODE" -eq 1 ] && [ -f deploy/.env ]; then
  BACKEND_IMAGE=$(grep -E '^BACKEND_IMAGE=' deploy/.env | tail -n1 | cut -d= -f2- || true)
  FRONTEND_IMAGE=$(grep -E '^FRONTEND_IMAGE=' deploy/.env | tail -n1 | cut -d= -f2- || true)
  if [ -z "$BACKEND_IMAGE" ] || [ -z "$FRONTEND_IMAGE" ]; then
    fail "--pull mode requires BACKEND_IMAGE and FRONTEND_IMAGE in deploy/.env"
  else
    ok "prebuilt image names configured"
  fi
fi

if [ "$FAIL" -ne 0 ]; then
  echo "==> Preflight FAILED" >&2
  exit 1
fi

echo "==> Preflight OK"
