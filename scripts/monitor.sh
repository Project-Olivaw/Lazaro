#!/usr/bin/env bash
# The robot's USB console: logs (# …), JSON telemetry, and a command line — type `help` + Enter.
#   ./scripts/monitor.sh
#   PORT=/dev/cu.usbmodem01 ./scripts/monitor.sh
# The port only exists while the firmware runs and re-enumerates on every reset: run it again.
set -euo pipefail
# shellcheck disable=SC1090
. "$HOME/export-esp.sh" 2>/dev/null || true
PORT="${PORT:-$(ls /dev/cu.usbmodem* /dev/ttyACM* 2>/dev/null | head -1 || true)}"
[ -n "$PORT" ] || { echo "No USB port. Is lazaro-fw running? (press RST)" >&2; exit 1; }
exec espflash monitor --chip esp32s2 --port "$PORT" --before no-reset
