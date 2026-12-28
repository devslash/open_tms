#!/usr/bin/env sh
# Optional: remove owner-only/internal files from a cloned repo on a CLIENT VPS.
# Usage: ./deploy/prepare-client-clone.sh --yes
set -eu

if [ "${1:-}" != "--yes" ]; then
  echo "This removes owner-only folders (internal/, .github/, .claude/, .vscode/)."
  echo "Run: $0 --yes"
  exit 1
fi

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$ROOT_DIR"

rm -rf internal .github .claude .vscode
echo "Client clone cleaned. Kept app code, deploy scripts, docs, docker files."
