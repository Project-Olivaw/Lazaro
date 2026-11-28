#!/usr/bin/env bash
# One-time setup (macOS / Linux): the Xtensa Rust toolchain + espflash for the firmware, uv for
# the simulator, pnpm for the app. Safe to re-run.
#   ./scripts/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."

need() { command -v "$1" >/dev/null || { echo "missing: $1 — $2" >&2; exit 1; }; }
need cargo "install Rust from https://rustup.rs"
need uv "install uv: curl -LsSf https://astral.sh/uv/install.sh | sh"

command -v espup >/dev/null || cargo install espup --locked
command -v espflash >/dev/null || cargo install espflash --locked
# The S2 is Xtensa: only the "esp" toolchain (and its GCC linker) can build it.
[ -f "$HOME/export-esp.sh" ] || espup install --targets esp32s2

echo "==> simulator (Python 3.12 via uv)"
(cd sim && uv sync)

if command -v pnpm >/dev/null; then
  echo "==> app dependencies"
  (cd app && pnpm install)
else
  echo "pnpm not found — skip the app for now (https://pnpm.io/installation)"
fi

cat <<'MSG'

Done. Every shell that builds firmware must first run:
    . ~/export-esp.sh
Next: ./scripts/verify.sh   (everything, no hardware)   ·   docs/03-wiring-bench.md
MSG
