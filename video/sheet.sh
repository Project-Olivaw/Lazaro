#!/usr/bin/env bash
# Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
# Contact sheet at given SECONDS: look at it before every full render.
#   ./sheet.sh <out.png> <sec> [sec ...]        (composition: Tutorial)
set -euo pipefail
cd "$(dirname "$0")"
out="$1"; shift
mkdir -p "$(dirname "$out")"
[[ $# -ge 2 ]] || { echo "give at least two times" >&2; exit 1; }
tmp="$(mktemp -d)"
./node_modules/.bin/remotion bundle --out-dir="$tmp/bundle" --log=error >/dev/null
i=0
for s in "$@"; do
  f=$(python3 -c "print(int(round($s*30)))")
  ./node_modules/.bin/remotion still "$tmp/bundle" Tutorial "$tmp/$(printf %03d $i).png" --frame="$f" --scale=0.4 --log=error >/dev/null &
  i=$((i+1)); if (( i % 4 == 0 )); then wait; fi
done
wait
n=$i; cols=4
inputs=(); for f in "$tmp"/[0-9]*.png; do inputs+=(-i "$f"); done
layout=$(python3 -c "print('|'.join(f'{(k%$cols)*768}_{(k//$cols)*432}' for k in range($n)))")
ffmpeg -v error -y "${inputs[@]}" -filter_complex "$(for k in $(seq 0 $((n-1))); do printf '[%d]' "$k"; done)xstack=inputs=$n:layout=$layout:fill=white" "$out"
rm -rf "$tmp"
echo "$out"
