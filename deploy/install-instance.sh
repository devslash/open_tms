#!/usr/bin/env sh
# One-shot Fleetexia instance installer (fresh VPS / first deployment).
# Usage:
#   ./deploy/install-instance.sh
#
# What it does:
#   - validates Docker/Compose prerequisites
#   - creates deploy/.env from template if missing
#   - generates missing secrets (JWT, credentials encryption key, DB password)
#   - builds and starts the production stack
#   - waits for backend health
#
# It does NOT create the first admin user or seed demo data.
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

echo "==> Fleetexia one-shot install"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required. Install Docker first." >&2
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose v2 (docker compose) is required." >&2
  exit 1
fi

if [ ! -f deploy/.env ]; then
  cp deploy/.env.example deploy/.env
  echo "==> Created deploy/.env from deploy/.env.example"
fi

# Generate a URL-safe random secret.
gen_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 48
  else
    # Fallback: /dev/urandom, hex-encoded.
    od -An -N48 -tx1 /dev/urandom | tr -d ' \n'
  fi
}

# Replace KEY=empty line with generated value.
set_if_empty() {
  key="$1"
  value="$2"
  if grep -q "^${key}=$" deploy/.env; then
    # Use awk to avoid sed portability issues with special chars.
    tmp="deploy/.env.tmp"
    awk -v k="$key" -v v="$value" 'BEGIN{done=0} $0==k"=" && !done {print k"="v; done=1; next} {print}' deploy/.env > "$tmp"
    mv "$tmp" deploy/.env
    echo "==> Generated ${key}"
  fi
}

set_if_empty "JWT_SECRET" "$(gen_secret)"
set_if_empty "CREDENTIALS_ENCRYPTION_KEY" "$(gen_secret)"

# Generate DB password only when it still has the example value.
if grep -q '^POSTGRES_PASSWORD=changez-moi-mot-de-passe-solide$' deploy/.env; then
  db_pass=$(gen_secret | cut -c1-32)
  tmp="deploy/.env.tmp"
  awk -v v="$db_pass" 'BEGIN{done=0} $0=="POSTGRES_PASSWORD=changez-moi-mot-de-passe-solide" && !done {print "POSTGRES_PASSWORD="v; done=1; next} {print}' deploy/.env > "$tmp"
  mv "$tmp" deploy/.env
  echo "==> Generated POSTGRES_PASSWORD"
fi

chmod 600 deploy/.env || true

echo "==> IMPORTANT: review deploy/.env before exposing the instance publicly."
echo "    Required to set manually: PUBLIC_URL, CORS_ORIGINS, VITE_API_URL, CADDY_SITE_ADDRESS (TLS mode)."

echo "==> Building and starting containers"
docker compose -f docker-compose.prod.yml --env-file deploy/.env up -d --build --remove-orphans

echo "==> Waiting for backend health"
i=0
while [ "$i" -lt 60 ]; do
  if docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T backend \
      wget -q -O - http://127.0.0.1:3001/health >/dev/null 2>&1; then
    echo "==> Backend is healthy."
    echo ""
    echo "Next steps:"
    BUILD_PROFILE=$(grep -E '^BUILD_PROFILE=' deploy/.env | tail -n1 | cut -d= -f2- || echo client)
    echo "  - Client instance (empty, recommended): create first admin user"
    echo "      docker compose -f docker-compose.prod.yml --env-file deploy/.env exec backend \\"
    echo "        node dist/scripts/bootstrap-admin.js --email admin@example.com --password 'StrongPass1' --org 'My Org' --type shipper"
    if [ "${BUILD_PROFILE:-client}" = "demo" ]; then
      echo "  - Demo instance (DESTRUCTIVE on existing data, demo profile only):"
      echo "      docker compose -f docker-compose.prod.yml --env-file deploy/.env exec backend node dist/scripts/comprehensive-seed.js"
    else
      echo "  - Demo data: NOT available in client build (BUILD_PROFILE=client)."
      echo "      Keep demo as cloning reference; for a demo instance rebuild with BUILD_PROFILE=demo then run comprehensive-seed.js explicitly."
    fi
    echo "  - Check status: docker compose -f docker-compose.prod.yml --env-file deploy/.env ps"
    exit 0
  fi
  i=$((i + 1))
  sleep 2
done

echo "Health check failed. Inspect logs:" >&2
echo "  docker compose -f docker-compose.prod.yml --env-file deploy/.env logs --tail=200 backend worker" >&2
exit 1
