#!/usr/bin/env bash
# Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
# Renders the tutorial and its thumbnail into out/.
#   ./render.sh            -> out/<project>-tutorial-<yyyymmdd>.mp4, out/thumbnail-1280x720.png
#                             dist/<project>-tutorial.mp4, dist/thumbnail-1280x720.png (committed)
# Syncs footage first, then normalises the sound to -14 LUFS (YouTube's target) in two passes
# without touching the picture. With no footage yet the track is silent and is left alone.
set -euo pipefail
cd "$(dirname "$0")"
./sync-footage.sh >/dev/null
pnpm exec tsx tools/docs.ts
mkdir -p out
SLUG="$(node -p "require('./package.json').name.replace(/-video$/, '')")"
F="out/${SLUG}-tutorial-$(date +%Y%m%d).mp4"
./node_modules/.bin/remotion render Tutorial "$F" --crf=17 --concurrency=6 --log=error
./node_modules/.bin/remotion still Thumb out/thumbnail-1280x720.png --log=error

M=$(ffmpeg -hide_banner -nostats -i "$F" -af "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json" -f null - 2>&1 | awk '/^\{/,/^\}/')
val() { printf '%s' "$M" | python3 -c "import json,sys; print(json.load(sys.stdin)['$1'])"; }
if [[ "$(val input_i)" != "-inf" ]]; then
  ffmpeg -v error -y -i "$F" -c:v copy -af "loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(val input_i):measured_TP=$(val input_tp):measured_LRA=$(val input_lra):measured_thresh=$(val input_thresh):offset=$(val target_offset):linear=true" -c:a aac -b:a 192k -movflags +faststart "${F%.mp4}.norm.mp4"
  mv "${F%.mp4}.norm.mp4" "$F"
fi
# dist/ is the copy that lives in git: the same video, encoded smaller, and under GitHub's 100 MB limit.
mkdir -p dist
D="dist/${SLUG}-tutorial.mp4"
cp out/thumbnail-1280x720.png dist/thumbnail-1280x720.png
ffmpeg -v error -y -i "$F" -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -c:a copy -movflags +faststart "$D"
if (( $(stat -f%z "$D" 2>/dev/null || stat -c%s "$D") > 95000000 )); then
  ffmpeg -v error -y -i "$F" -vf scale=1280:720 -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -c:a copy -movflags +faststart "$D"
fi
echo ">> $D ($(du -h "$D" | cut -f1))"
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate:format=duration -of compact "$F"
echo ">> $F"
