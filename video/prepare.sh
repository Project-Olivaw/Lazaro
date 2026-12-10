#!/usr/bin/env bash
# Clips this project already has: the simulator renders from the training guide fill their slots.
set -euo pipefail
cd "$(dirname "$0")"
[[ -f footage/sim-grid.mp4 ]] || cp ../docs/images/grid-getup.mp4 footage/sim-grid.mp4
[[ -f footage/sim-progress.mp4 ]] || cp ../docs/images/progress-getup.mp4 footage/sim-progress.mp4
