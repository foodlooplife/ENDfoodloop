#!/usr/bin/env bash
# Builds consistent monochrome App Store marketing frames from raw app captures.
# Usage: bash frame.sh [6.7in|6.5in]   (no arg = all sizes)
set -euo pipefail

ROOT="/home/runner/workspace/screenshots"
RAW="$ROOT/raw"
FONT_DIR="/home/runner/workspace/node_modules/.pnpm/@expo-google-fonts+inter@0.4.2/node_modules/@expo-google-fonts/inter"
F_BOLD="$FONT_DIR/700Bold/Inter_700Bold.ttf"
F_REG="$FONT_DIR/400Regular/Inter_400Regular.ttf"
MARK="/tmp/iconwork/mark_black_clean.png"

INK="#0B0B0C"
SUB="#6E6E73"
FILTER="${1:-all}"
ONLY="${2:-all}"

ITEMS=(
  "today|Dein Biological Score — jeden Morgen neu|Ein Wert, der deinen ganzen Tag steuert."
  "score-detail|Verstehe, warum dein Score sich bewegt|Transparenz statt Blackbox — Tag für Tag."
  "coach|Ein KI-Coach, der erklärt — nie diagnostiziert|Klartext zu deinem Score, sicher abgegrenzt."
  "pillar-recover|Recover · Move · Fuel · Mind — vier Säulen|Jede Säule mit eigener Tiefe und Protokoll."
  "connect|Dein Score führt dich zum richtigen Studio|Passende Partner, nach deinem Score gerankt."
)

# label|W|H|screen_w|top
SIZES=(
  "6.7in|1290|2796|1010|480"
  "6.5in|1242|2688|972|462"
)

for size in "${SIZES[@]}"; do
  IFS='|' read -r sname W H SW TOP <<< "$size"
  [ "$FILTER" != "all" ] && [ "$FILTER" != "$sname" ] && continue

  SH=$(( SW*932/430 ))
  radius=$(( SW*85/1000 ))
  SX=$(( (W-SW)/2 ))
  pad=90
  dir="$ROOT/appstore/$sname"
  mkdir -p "$dir"
  P="/tmp/frame_$sname"; mkdir -p "$P"

  # --- precompute identical-per-size assets once (cached in /tmp) ---
  if [ ! -f "$P/base.png" ]; then
    magick -size ${SW}x${SH} xc:none -fill white -draw "roundrectangle 0,0,$((SW-1)),$((SH-1)),$radius,$radius" "$P/mask.png"
    magick -size $((SW+pad*2))x$((SH+pad*2)) xc:none \
      -fill "#00000055" -draw "roundrectangle ${pad},$((pad+16)),$((pad+SW)),$((pad+SH+16)),$radius,$radius" \
      -blur 0x26 "$P/shadow.png"
    magick -size ${W}x${H} gradient:#FFFFFF-#ECECEE -depth 8 "$P/bg.png"
    markw=$(( W*62/1000 ))
    magick "$MARK" -resize ${markw}x "$P/mk.png"
    mky=$(( TOP*10/100 ))
    magick "$P/bg.png" "$P/shadow.png" -geometry +$((SX-pad))+$((TOP-pad)) -composite \
      "$P/mk.png" -gravity North -geometry +0+${mky} -composite "$P/base.png"
  fi

  headpt=$(( W*47/1000 ))
  subpt=$(( W*27/1000 ))
  txtw=$(( W*84/100 ))
  heady=$(( TOP*32/100 ))

  i=1
  for item in "${ITEMS[@]}"; do
    IFS='|' read -r slug head sub <<< "$item"
    if [ "$ONLY" != "all" ] && [ "$ONLY" != "$slug" ]; then i=$((i+1)); continue; fi
    out="$dir/$(printf '%02d' $i)-${slug}-${W}x${H}.png"
    t=$(mktemp -d)

    magick "$RAW/$slug.jpg" -filter Lanczos -resize ${SW}x${SH}! -unsharp 0x0.8+0.55+0 "$t/up.png"
    magick "$t/up.png" "$P/mask.png" -alpha off -compose CopyOpacity -composite \
      -fill none -stroke "#D7D7DC" -strokewidth 2 \
      -draw "roundrectangle 1,1,$((SW-2)),$((SH-2)),$radius,$radius" "$t/screen.png"

    magick -background none -fill "$INK" -font "$F_BOLD" -pointsize $headpt -interline-spacing 6 \
      -size ${txtw}x -gravity center caption:"$head" "$t/head.png"
    magick -background none -fill "$SUB" -font "$F_REG" -pointsize $subpt \
      -size ${txtw}x -gravity center caption:"$sub" "$t/sub.png"
    hh=$(magick identify -format '%h' "$t/head.png")
    subY=$(( heady + hh + W*20/1000 ))

    magick "$P/base.png" "$t/screen.png" -geometry +${SX}+${TOP} -composite \
      "$t/head.png" -gravity North -geometry +0+${heady} -composite \
      "$t/sub.png" -gravity North -geometry +0+${subY} -composite \
      -alpha remove -alpha off -depth 8 -colorspace sRGB -strip "$out"
    rm -rf "$t"
    echo "made $out"
    i=$((i+1))
  done
done
echo "DONE $FILTER"
