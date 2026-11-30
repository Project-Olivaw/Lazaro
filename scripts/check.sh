#!/usr/bin/env bash
# Is the robot connected and answering?  (no flashing — safe to run any time)
#   ./scripts/check.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
exec uv run --quiet --project "$ROOT/sim" python "$ROOT/scripts/flash_s2.py" --check
