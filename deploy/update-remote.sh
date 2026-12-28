#!/usr/bin/env sh
# One-shot remote update over SSH.
# Usage:
#   ./deploy/update-remote.sh <ssh-target> <remote-dir> <tag> [--pull]
# Examples:
#   ./deploy/update-remote.sh root@1.2.3.4 /opt/fleetexia v1.2.3 --pull
#   ./deploy/update-remote.sh fleetexia@client-a /opt/fleetexia-client-a v1.2.3
#
# Requires SSH key access to the target.
set -eu

if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
  echo "Usage: $0 <ssh-target> <remote-dir> <tag> [--pull|--skip-backup]"
  exit 0
fi

TARGET=${1:-}
REMOTE_DIR=${2:-}
REF=${3:-}
MODE_FLAG=${4:-}

if [ -z "$TARGET" ] || [ -z "$REMOTE_DIR" ] || [ -z "$REF" ]; then
  echo "Usage: $0 <ssh-target> <remote-dir> <tag> [--pull|--skip-backup]" >&2
  exit 1
fi

echo "==> Updating $TARGET ($REMOTE_DIR) -> $REF"
ssh "$TARGET" "cd '$REMOTE_DIR' && ./deploy/update-instance.sh ${MODE_FLAG} '$REF'"
echo "==> Remote update finished: $TARGET"
