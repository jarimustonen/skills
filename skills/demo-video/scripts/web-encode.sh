#!/usr/bin/env bash
# The web copies of a rendered video: a 720p30 MP4 without audio that starts
# playing before it has fully loaded (faststart), and the poster as JPEG and
# WebP from a still. A page that runs the live scene needs only the poster;
# the MP4 is for places that cannot run a scene (mail, chat, a slide).
#
#   web-encode.sh <video.mp4> <poster-still.png> <out-dir> <name>
#
# Writes <out-dir>/<name>-web.mp4, <name>-poster.jpg and <name>-poster.webp and
# prints their sizes. The still comes from `render.mjs stills <scene.html> <t>`
# at the moment the poster should show (a frame that explains the video on
# its own, with its caption). CRF 28 makes a 30-second UI video about 1 MB; raise CRF (env) if a page has a smaller budget.
set -euo pipefail
[ $# -eq 4 ] || { echo "usage: web-encode.sh <video.mp4> <poster-still.png> <out-dir> <name>" >&2; exit 2; }
video=$1 still=$2 out=$3 name=$4
mkdir -p "$out"
ffmpeg -loglevel error -y -i "$video" -an \
  -vf "fps=30,scale=1280:720:flags=lanczos" \
  -c:v libx264 -preset slow -crf "${CRF:-28}" -pix_fmt yuv420p -movflags +faststart \
  "$out/$name-web.mp4"
ffmpeg -loglevel error -y -i "$still" -vf "scale=1920:1080:flags=lanczos" -q:v 3 "$out/$name-poster.jpg"
ffmpeg -loglevel error -y -i "$still" -vf "scale=1920:1080:flags=lanczos" -c:v libwebp -quality 82 "$out/$name-poster.webp"
for f in "$out/$name-web.mp4" "$out/$name-poster.jpg" "$out/$name-poster.webp"; do
  printf '%s\t%s\n' "$(du -h "$f" | cut -f1)" "$f"
done
