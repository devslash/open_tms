#!/usr/bin/env sh
# Update all instances listed in deploy/instances.txt (one-shot fleet update).
# Usage:
#   ./deploy/update-all.sh v1.2.3
#
# Inventory format (tab or spaces): <ssh-target> <remote-dir> [--pull|--skip-backup]
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

REF=${1:-}
INVENTORY=${2:-"$ROOT_DIR/deploy/instances.txt"}

if [ -z "$REF" ]; then
  echo "Usage: $0 <tag> [inventory-file]" >&2
  exit 1
fi
if [ ! -f "$INVENTORY" ]; then
  echo "Missing inventory file: $INVENTORY" >&2
  echo "Copy deploy/instances.example.txt to deploy/instances.txt" >&2
  exit 1
fi

echo "==> Fleet update to $REF using $INVENTORY"
FAIL=0
while IFS= read -r line || [ -n "$line" ]; do
  # skip comments/empty lines
  case "$line" in
    ''|\#*) continue ;;
  esac
  # shellcheck disable=SC2086
  set -- $line
  TARGET=$1
  REMOTE_DIR=$2
  MODE_FLAG=${3:-}
  if [ -z "${TARGET:-}" ] || [ -z "${REMOTE_DIR:-}" ]; then
    echo "Skipping invalid line: $line" >&2
    continue
  fi
  echo ""
  echo "==> $TARGET ($REMOTE_DIR)"
  if ./deploy/update-remote.sh "$TARGET" "$REMOTE_DIR" "$REF" "$MODE_FLAG"; then
    echo "==> OK: $TARGET"
  else
    echo "==> FAILED: $TARGET" >&2
    FAIL=1
  fi
done < "$INVENTORY"

if [ "$FAIL" -ne 0 ]; then
  echo "One or more instance updates failed." >&2
  exit 1
fi

echo "==> All instances updated."
