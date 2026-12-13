#!/bin/sh
# Builds dist/ from an explicit allowlist of public app files.
# Anything not listed here (docs, config, tests, future files) is never deployed.
set -eu
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist/icons
cp index.html sw.js manifest.webmanifest icon.svg _headers dist/
cp icons/apple-touch-icon.png icons/icon-192.png icons/icon-512.png icons/icon-maskable-512.png dist/icons/
echo "Built dist/ with $(find dist -type f | wc -l | tr -d ' ') files"
