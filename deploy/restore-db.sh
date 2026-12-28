#!/usr/bin/env sh
# Restore a PostgreSQL dump into the running Fleetexia instance.
# Usage:
#   ./deploy/restore-db.sh --yes <backup.dump|backup.sql>
#
# WARNING: overwrites database objects. A safety backup is taken first.
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

CONFIRMED=0
DUMP_FILE=""
for arg in "$@"; do
  case "$arg" in
    --yes) CONFIRMED=1 ;;
    -h|--help)
      echo "Usage: $0 --yes <backup.dump|backup.sql>"
      exit 0
      ;;
    *) DUMP_FILE="$arg" ;;
  esac
done

if [ -z "$DUMP_FILE" ] || [ "$CONFIRMED" -ne 1 ]; then
  echo "Usage: $0 --yes <backup.dump|backup.sql>" >&2
  echo "Refusing to restore without --yes." >&2
  exit 1
fi
if [ ! -f "$DUMP_FILE" ]; then
  echo "Dump file not found: $DUMP_FILE" >&2
  exit 1
fi
if [ ! -f deploy/.env ]; then
  echo "Missing deploy/.env" >&2
  exit 1
fi

echo "==> Safety backup before restore"
./deploy/backup-db.sh "$ROOT_DIR/backups" >/dev/null

echo "==> Restoring database from $DUMP_FILE"
case "$DUMP_FILE" in
  *.dump|*.backup|*.pgdump)
    docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T db \
      sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges' < "$DUMP_FILE"
    ;;
  *.sql)
    docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T db \
      sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$DUMP_FILE"
    ;;
  *)
    echo "Unsupported dump format: $DUMP_FILE (expected .dump or .sql)" >&2
    exit 1
    ;;
esac

echo "==> Restarting backend/worker"
docker compose -f docker-compose.prod.yml --env-file deploy/.env restart backend worker

echo "==> Restore completed. Verify /health and /ready."
