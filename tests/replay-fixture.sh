#!/bin/sh
# Manual vision regression: run in a private scratch directory, then give only
# replay.mp4 to an investigator. Requires ImageMagick, DejaVu Sans and FFmpeg.
# Ask: "A red message just flashed. What did it say? Any other visual bugs?"
# Expect E731 at ~8 s AND the persistent one-letter column. The blinking gray
# block is a distractor. Neither the network cause nor design intent is known.
set -eu
work=$(mktemp -d)
trap 'rm -f "$work/base.png" "$work/flash.png"; rmdir "$work"' EXIT
im=convert
if command -v magick >/dev/null; then im=magick; fi
"$im" -size 1280x720 xc:'#f4f6fb' -font DejaVu-Sans -fill '#273555' -pointsize 24 \
  -draw 'text 45,50 "Workspace"' -fill white -draw 'roundrectangle 280,75 1200,680 15,15' \
  -fill '#fff3cc' -stroke '#cb8d10' -draw 'roundrectangle 335,100 369,635 7,7' \
  -stroke none -fill '#251b0e' -pointsize 21 -interline-spacing 2 \
  -annotate +344+128 'S\ny\nn\nc\n \np\na\nu\ns\ne\nd\n \nr\ne\nt\nr\ny' \
  -fill '#273555' -pointsize 23 \
  -draw 'text 455,170 "Recent activity" text 455,260 "Import ready" text 455,350 "Draft saved"' "$work/base.png"
"$im" "$work/base.png" -fill '#ac202a' -draw 'roundrectangle 720,490 1150,566 10,10' \
  -fill white -pointsize 26 -font DejaVu-Sans -draw 'text 750,536 "Upload failed: E731"' "$work/flash.png"
ffmpeg -n -v error -loop 1 -framerate 30 -i "$work/base.png" -loop 1 -framerate 30 -i "$work/flash.png" \
  -filter_complex "[0:v][1:v]overlay=enable='between(n,241,244)',drawbox=x=30:y=130:w=120:h=40:t=fill:color=gray:enable='lt(mod(n,24),10)'" \
  -t 12 -pix_fmt yuv420p -threads 3 replay.mp4
