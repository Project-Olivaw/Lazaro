#!/usr/bin/env bash
# Build lazaro-fw and flash it to the Lolin S2 Mini over its native USB — no buttons when the
# Lázaro firmware is already running (it is rebooted into download mode with a 1200-baud touch).
#   ./scripts/flash.sh
#
# What it handles (details and the reasons in scripts/flash_s2.py and docs/04-flash-firmware.md):
#   Lázaro firmware running  → automatic (1200-baud touch)
#   first flash / other fw   → it asks for ONE boot dance: hold 0 → tap RST → release 0
#   ROM USB quirks           → flashes with --no-stub, one command per download-mode session,
#                              tolerates the FlashEnd quirk, waits for the firmware to boot
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1090
. "$HOME/export-esp.sh" 2>/dev/null || { echo "~/export-esp.sh not found — run ./scripts/setup.sh" >&2; exit 1; }

echo "==> building lazaro-fw"
(cd "$ROOT/firmware/lazaro-fw" && cargo build --release)
ELF="$ROOT/firmware/target-xtensa/xtensa-esp32s2-none-elf/release/lazaro-fw"

exec uv run --quiet --project "$ROOT/sim" python "$ROOT/scripts/flash_s2.py" "$ELF"
