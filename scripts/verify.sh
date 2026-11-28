#!/usr/bin/env bash
# The single gate — everything that can be checked without hardware.
#   ./scripts/verify.sh            # all
#   FAST=1 ./scripts/verify.sh     # skip the xtensa build and the SITL test
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
step() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

step "sim: generated files are current (codegen, fixtures)"
(cd "$ROOT/sim" && uv run lazaro codegen >/dev/null && uv run lazaro fixtures >/dev/null)
git -C "$ROOT" diff --quiet -- firmware/lazaro-params fixtures || {
  echo "generated files changed — commit them (they are part of the contract)"; git -C "$ROOT" diff --stat -- firmware/lazaro-params fixtures; }

step "sim: ruff + pyright + pytest"
(cd "$ROOT/sim" && uv run ruff check src tests && uv run pyright && uv run pytest -q ${FAST:+-k "not sitl"})

step "firmware host crates: test + clippy + no_std check"
(cd "$ROOT/firmware" && cargo test -q && cargo clippy -q --all-targets -- -D warnings \
  && rustup target list --installed | grep -q thumbv7em-none-eabihf \
  && cargo build -q -p lazaro-core --target thumbv7em-none-eabihf || echo "(no_std check skipped: rustup target add thumbv7em-none-eabihf)")

if [ -z "${FAST:-}" ] && [ -f "$HOME/export-esp.sh" ]; then
  step "firmware: xtensa-esp32s2 build + clippy"
  # shellcheck disable=SC1090
  (cd "$ROOT/firmware/lazaro-fw" && . "$HOME/export-esp.sh" && cargo build --release -q && cargo clippy --release -q -- -D warnings)
  SZ=$(find "$HOME/.rustup/toolchains/esp" -name xtensa-esp32s2-elf-size | head -1)
  [ -n "$SZ" ] && "$SZ" "$ROOT/firmware/target-xtensa/xtensa-esp32s2-none-elf/release/lazaro-fw"
else
  echo "(xtensa build skipped)"
fi

if [ -d "$ROOT/app/node_modules" ]; then
  step "app: pnpm verify"
  (cd "$ROOT/app" && pnpm verify)
else
  echo "(app skipped: cd app && pnpm install)"
fi
step "all green"
