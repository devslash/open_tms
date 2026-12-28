#!/usr/bin/env sh
# Tail logs for a Fleetexia instance.
# Usage:
#   ./deploy/logs-instance.sh            # backend + worker
#   ./deploy/logs-instance.sh backend    # specific service
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

if [ ! -f deploy/.env ]; then
  echo "Missing deploy/.env" >&2
  exit 1
fi

if [ "$#" -eq 0 ]; then
  set -- backend worker
fi

docker compose -f docker-compose.prod.yml --env-file deploy/.env logs -f --tail=200 "$@"
