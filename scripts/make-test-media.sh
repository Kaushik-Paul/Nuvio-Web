#!/usr/bin/env bash
# Generates small test videos in test-media/ (gitignored) for local playback and subtitle tests.
# Needs ffmpeg. Usage: scripts/make-test-media.sh
set -euo pipefail
out="$(cd "$(dirname "$0")/.." && pwd)/test-media"
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

cat > "$tmp/en.srt" <<'SRT'
1
00:00:01,000 --> 00:00:04,000
First English line (SRT)

2
00:00:05,000 --> 00:00:09,000
Second English line, <i>in italics</i>

3
00:00:20,000 --> 00:00:24,000
Line at twenty seconds
SRT

cat > "$tmp/es.ass" <<'ASS'
[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFF00,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:02.00,0:00:06.00,Default,,0,0,0,,Primera línea en español (ASS)
Dialogue: 0,0:00:10.00,0:00:14.00,Default,,0,0,0,,{\an8}Segunda línea, arriba
ASS

# 30 s, 720p H.264 + AAC. Short keyframe interval so there are several clusters and cues.
video=(-f lavfi -i "testsrc2=size=1280x720:rate=24:duration=30" -f lavfi -i "sine=frequency=440:duration=30")
enc=(-c:v libx264 -preset veryfast -g 48 -pix_fmt yuv420p -c:a aac -b:a 96k)

ffmpeg -loglevel error -y "${video[@]}" "${enc[@]}" -movflags +faststart "$out/test-h264.mp4"

# MKV with two text subtitle tracks (SRT, ASS) and cue points for them.
ffmpeg -loglevel error -y "${video[@]}" -i "$tmp/en.srt" -i "$tmp/es.ass" \
  -map 0:v -map 1:a -map 2:s -map 3:s "${enc[@]}" -c:s:0 srt -c:s:1 ass \
  -metadata:s:s:0 language=eng -metadata:s:s:0 title="English (SRT)" \
  -metadata:s:s:1 language=spa -metadata:s:s:1 title="Spanish (ASS)" \
  -cues_to_front 1 "$out/test-subs.mkv"

ls -la "$out"
