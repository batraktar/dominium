#!/usr/bin/env bash
# Stills of the home hero relief (first frame) for every layout and look, compressed to AVIF and WebP.
# Run against a local stand after the relief or its data changes:  scripts/hero_posters.sh http://localhost:8807
set -euo pipefail
BASE="${1:-http://localhost:8807}"
CH="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/static/carpaty/img/hero"
TMP="$(mktemp -d)"
mkdir -p "$OUT"
for look in topo night; do
  for spec in "wide 1440 900 1.5" "tablet 768 655 2" "phone 390 540 2"; do
    read -r name w h scale <<<"$spec"
    "$CH" --headless=new --use-angle=metal --hide-scrollbars --user-data-dir="$TMP/profile" \
      --window-size="$w,$h" --force-device-scale-factor="$scale" --virtual-time-budget=15000 \
      --screenshot="$TMP/$look-$name.png" "$BASE/?poster=$look&w=$w" 2>/dev/null
    cwebp -quiet -q 74 -m 6 "$TMP/$look-$name.png" -o "$OUT/$look-$name.webp"
    avifenc -q 52 -s 4 "$TMP/$look-$name.png" "$OUT/$look-$name.avif" >/dev/null
    echo "$look-$name: $(wc -c <"$OUT/$look-$name.avif") B avif, $(wc -c <"$OUT/$look-$name.webp") B webp"
  done
done
