#!/usr/bin/env bash
# Turn a generated clip into a scroll-scrub frame sequence.
# Usage: scripts/make-frames.sh path/to/clip.mp4 hero [fps] [width]
set -euo pipefail
src="$1"; name="$2"; fps="${3:-24}"; width="${4:-1600}"
out="public/media/$name"
mkdir -p "$out"
ffmpeg -v error -y -i "$src" -vf "fps=$fps,scale=$width:-2:flags=lanczos" -an -c:v libwebp -quality 72 "$out/%04d.webp"
count=$(find "$out" -name '*.webp' | wc -l)
echo "$count frames in $out. Set { name: \"$name\", frames: $count } in data/media.ts"
