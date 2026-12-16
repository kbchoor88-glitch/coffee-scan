#!/bin/sh
# Builds the iPhone/web version into docs/app from the Android app's web files.
set -e
cd "$(dirname "$0")/.."
OUT=docs/app
rm -rf "$OUT"; mkdir -p "$OUT"
cp app/src/main/assets/* "$OUT"/
cp web/web-bridge.js web/manifest.webmanifest web/sw.js "$OUT"/
cp -r web/tess "$OUT"/
python3 web/patch_index.py "$OUT/index.html"
python3 - <<'PY'
from PIL import Image
src = Image.open('app/src/main/assets/bean.jpg').convert('RGB')
for n in (180, 192, 512):
    src.resize((n, n), Image.LANCZOS).save(f'docs/app/icon-{n}.png')
PY
echo "web build done"
