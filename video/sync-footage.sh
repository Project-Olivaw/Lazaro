#!/usr/bin/env bash
# Olivaw makerkit file. Do not edit it in a project: change it in olivaw-makerkit and run `kit apply`.
# Prepares everything the video reads from public/:
#   footage/<id>.mp4|mov|m4v   -> public/footage/<id>.mp4   1920x1080, constant 30 fps
#   footage/thumb.jpg|png      -> public/footage/thumb.jpg  (real photo for the thumbnail)
#   footage/vo/<id>.m4a|wav|mp3, footage/music.*  -> public/footage/vo/<id>.m4a
#   ../docs/manual/img/*.png   -> public/manual/         (when the project has an assembly manual)
#   ../docs/figures/out/video/*.mp4 -> public/figures/   (figure clips: run docs/figures/build.sh first)
# and writes src/footage.json (what exists and how long it is). Run it after adding clips.
# Phones record variable frame rate, which stalls the renderer: every clip is re-encoded once.
# A portrait clip is centred over a blurred copy of itself instead of black bars.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p public/footage/vo public/manual public/figures footage/vo
# A project can fill footage/ with clips it already has (simulator renders, screen captures).
if [[ -x ./prepare.sh ]]; then ./prepare.sh; fi
if compgen -G "../docs/manual/img/*.png" >/dev/null; then cp ../docs/manual/img/*.png public/manual/; fi

clips=""; stills=""; audio=""; figures=""
shopt -s nullglob nocaseglob
for f in ../docs/figures/out/video/*.mp4; do
  [[ -f "public/figures/$(basename "$f")" && ! "$f" -nt "public/figures/$(basename "$f")" ]] || cp "$f" public/figures/
done
for f in public/figures/*.mp4; do
  secs="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")"
  figures="$figures\"$(basename "${f%.*}")\": $(printf '%.2f' "$secs"), "
done
for f in footage/*.mp4 footage/*.mov footage/*.m4v; do
  id="$(basename "${f%.*}" | tr '[:upper:]' '[:lower:]')"
  out="public/footage/$id.mp4"
  if [[ ! -f "$out" || "$f" -nt "$out" ]]; then
    echo "encoding $f"
    ffmpeg -v error -y -i "$f" -filter_complex \
      "[0:v]fps=30,split[a][b];[a]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,boxblur=30:4[bg];[b]scale=1920:1080:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p[v]" \
      -map "[v]" -map "0:a?" -fps_mode cfr -c:v libx264 -preset medium -crf 16 -g 30 -c:a aac -b:a 192k -movflags +faststart "$out"
  fi
  secs="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out")"
  clips="$clips\"$id\": $(printf '%.2f' "$secs"), "
done
for f in footage/thumb.jpg footage/thumb.jpeg footage/thumb.png; do
  [[ -f "$f" ]] || continue
  ffmpeg -v error -y -i "$f" -q:v 2 public/footage/thumb.jpg; stills='"thumb"'
done
for f in footage/vo/*.m4a footage/vo/*.wav footage/vo/*.mp3 footage/music.*; do
  id="$(basename "${f%.*}" | tr '[:upper:]' '[:lower:]')"
  out="public/footage/vo/$id.m4a"
  [[ -f "$out" && ! "$f" -nt "$out" ]] || ffmpeg -v error -y -i "$f" -vn -c:a aac -b:a 192k "$out"
  audio="$audio\"$id\", "
done
printf '{ "clips": { %s }, "stills": [%s], "audio": [%s], "figures": { %s } }\n' "${clips%, }" "$stills" "${audio%, }" "${figures%, }" > src/footage.json
cat src/footage.json
