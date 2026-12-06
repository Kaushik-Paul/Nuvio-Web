#!/usr/bin/env bash
# Makes the site icons in static/ from upstream's Nuvio logo (assets/brand/app_logo_mark.png).
# Needs ffmpeg. Usage: scripts/make-icons.sh <upstream-checkout-dir>
# The output is committed, so builds don't need ffmpeg; rerun only if the logo changes.
set -euo pipefail
src="${1:?usage: scripts/make-icons.sh <upstream-checkout-dir>}/assets/brand/app_logo_mark.png"
out="$(cd "$(dirname "$0")/.." && pwd)/static"
mkdir -p "$out"

# The 1080x1080 source has wide empty margins; crop to the mark with a small border.
crop="crop=600:600:255:240"
# Round the corners (radius = 22% of the side) by clearing alpha outside the curve.
round="format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(gt(pow(max(0,abs(X-W/2)-(W/2-W*0.22)),2)+pow(max(0,abs(Y-H/2)-(H/2-H*0.22)),2),pow(W*0.22,2)),0,255)'"

icon() { # size name [rounded]
  local filter="$crop,scale=$1:$1:flags=lanczos"
  [ "${3:-}" = rounded ] && filter="$filter,$round"
  ffmpeg -loglevel error -y -i "$src" -vf "$filter" "$out/$2"
}

icon 32 favicon.ico rounded
icon 32 favicon-32.png rounded
icon 192 icon-192.png rounded
icon 512 icon-512.png rounded
# iOS rounds home screen icons itself, so this one stays square and opaque.
icon 180 apple-touch-icon.png
ls -la "$out"
