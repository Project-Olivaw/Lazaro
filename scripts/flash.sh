#!/usr/bin/env bash
# Build lazaro-fw and flash it to the Lolin S2 Mini over its native USB.
#   ./scripts/flash.sh
#   PORT=/dev/cu.usbmodem01 ./scripts/flash.sh   # pick the port explicitly
#   NO_TOUCH=1 ./scripts/flash.sh                # skip the automatic 1200-baud touch
#
# The S2 Mini has no USB-UART bridge: the chip must be in ROM download mode to be flashed.
#  * First flash ever (or the firmware is not running) — the "boot dance":
#      1. hold the button labelled 0 (BOOT, GPIO0)  2. tap RST  3. release 0  4. run this script.
#  * Once lazaro-fw runs, no buttons: this script sends the "1200-baud touch" to the firmware's
#    port, the firmware reboots into the ROM downloader, and flashing starts.
#  * After flashing, press RST once if the robot does not boot by itself.
set -euo pipefail
cd "$(dirname "$0")/../firmware/lazaro-fw"
# shellcheck disable=SC1090
. "$HOME/export-esp.sh" 2>/dev/null || { echo "~/export-esp.sh not found — run ./scripts/setup.sh" >&2; exit 1; }

ELF=../target-xtensa/xtensa-esp32s2-none-elf/release/lazaro-fw
list_ports() { ls /dev/cu.usbmodem* /dev/ttyACM* 2>/dev/null || true; }

echo "==> building lazaro-fw"
cargo build --release

PORT="${PORT:-$(list_ports | head -1)}"
if [ -n "$PORT" ] && [ -z "${NO_TOUCH:-}" ]; then
  echo "==> 1200-baud touch on $PORT (harmless if already in download mode)"
  if [ "$(uname)" = "Darwin" ]; then stty -f "$PORT" 1200 2>/dev/null || true
  else stty -F "$PORT" 1200 2>/dev/null || true; fi
  sleep 2
  PORT="$(list_ports | head -1)"
fi
if [ -z "$PORT" ]; then
  cat <<'MSG'
No USB port found. Put the S2 Mini in ROM download mode:
    hold 0 (BOOT) -> tap RST -> release 0
Waiting up to 60 s for the port...
MSG
  for _ in $(seq 1 60); do PORT="$(list_ports | head -1)"; [ -n "$PORT" ] && break; sleep 1; done
  [ -n "$PORT" ] || { echo "Still no port. Use a DATA cable, not a charge-only one." >&2; exit 1; }
fi
echo "==> flashing to $PORT"
espflash flash --chip esp32s2 --port "$PORT" --before no-reset --after watchdog-reset "$ELF"
echo "Done. Press RST if the LED does not blink. Then: ./scripts/monitor.sh"
