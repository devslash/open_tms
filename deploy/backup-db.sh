#!/usr/bin/env sh
# Back up the Fleetexia PostgreSQL database of this instance.
# Usage: ./deploy/backup-db.sh [output-dir]
# Keeps the last BACKUP_KEEP dumps (default 14).
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

if [ ! -f deploy/.env ]; then
  echo "Missing deploy/.env" >&2
  exit 1
fi

OUT_DIR=${1:-"$ROOT_DIR/backups"}
KEEP=${BACKUP_KEEP:-14}
mkdir -p "$OUT_DIR"

STAMP=$(date +%Y%m%d-%H%M%S)
TARGET="$OUT_DIR/backup-$STAMP.sql"
TMP="$TARGET.tmp"

docker compose -f docker-compose.prod.yml --env-file deploy/.env exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$TMP"
mv "$TMP" "$TARGET"

# Keep only the newest $KEEP dumps.
ls -1t "$OUT_DIR"/backup-*.sql 2>/dev/null | awk -v keep="$KEEP" 'NR > keep' | while IFS= read -r old; do
  rm -f "$old"
done

echo "$TARGET"
