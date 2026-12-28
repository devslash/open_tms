#!/usr/bin/env sh
# Back up the Fleetexia PostgreSQL database of this instance.
# Usage: ./deploy/backup-db.sh [output-dir]
# Produces a compressed custom-format dump (*.dump) suitable for pg_restore.
# Keeps the last BACKUP_KEEP dumps (default 14).
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

if [ ! -f deploy/.env ]; then
  echo "Missing deploy/.env" >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required." >&2
  exit 1
fi

OUT_DIR=${1:-"$ROOT_DIR/backups"}
KEEP=${BACKUP_KEEP:-14}
mkdir -p "$OUT_DIR"

STAMP=$(date +%Y%m%d-%H%M%S)
TARGET="$OUT_DIR/backup-$STAMP.dump"
TMP="$TARGET.tmp"

echo "Creating database backup..." >&2
docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-privileges' > "$TMP"

# Basic integrity check: non-empty and pg_restore can list contents.
if [ ! -s "$TMP" ]; then
  rm -f "$TMP"
  echo "Backup failed: dump file is empty." >&2
  exit 1
fi
if ! docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T db \
  sh -c 'pg_restore --list >/dev/null 2>&1' < "$TMP"; then
  rm -f "$TMP"
  echo "Backup failed: dump integrity check (pg_restore --list) failed." >&2
  exit 1
fi

mv "$TMP" "$TARGET"

# Keep only the newest $KEEP dumps.
ls -1t "$OUT_DIR"/backup-*.dump "$OUT_DIR"/backup-*.sql 2>/dev/null | awk -v keep="$KEEP" 'NR > keep' | while IFS= read -r old; do
  rm -f -- "$old"
done

echo "$TARGET"
