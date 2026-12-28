#!/usr/bin/env sh
# Instance health + update readiness check.
# Usage: ./deploy/check-instance.sh [--pull] [--ref v1.2.3]
set -eu
ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"
./deploy/preflight-instance.sh "$@"
echo ""
./deploy/status-instance.sh
