#!/usr/bin/env bash
# Train → export → evaluate (float + quantised) → catalogue manifest, for every skill (or the ones
# given). Hours on a laptop CPU; run it in a terminal you can leave open.
#   ./scripts/train-all.sh                  # all five skills
#   ./scripts/train-all.sh getup wave       # just these
#   SKIP_TRAIN=1 ./scripts/train-all.sh     # re-export + re-evaluate the latest runs
set -euo pipefail
cd "$(dirname "$0")/../sim"
SKILLS=("${@:-getup lie_down wave getup_gentle lean}")
read -r -a SKILLS <<< "${SKILLS[*]}"
if [ -z "${SKIP_TRAIN:-}" ]; then
  for s in "${SKILLS[@]}"; do
    echo "=== train $s"
    uv run lazaro train "$s"
  done
fi
echo "=== export ${SKILLS[*]}"
uv run lazaro export "${SKILLS[@]}"
for s in "${SKILLS[@]}"; do
  echo "=== eval $s (float, then quantised)"
  uv run lazaro eval "$s" --write --episodes 200 | grep -E '"success_rate"'
  uv run lazaro eval "$s" --quantized --write --episodes 200 | grep -E '"success_rate"'
done
uv run lazaro export --manifest-only
echo "=== firmware: the generated policies are in firmware/lazaro-policy/src/generated/"
(cd ../firmware && cargo test -q -p lazaro-policy -p lazaro-core)
