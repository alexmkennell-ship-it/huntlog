# HuntLog

A mobile field journal for sightings, harvests, photos, waypoints, seasons, gear and license documents. The app runs without a user account. Install from an HTTPS origin for offline use.

## Local development

Run `python3 -m http.server 8080` from the repository root and open http://localhost:8080. Use sample records in a separate browser profile. A different origin has separate storage.

## Protect your records

Export a full backup before clearing site data or changing devices. Keep backups private and retain the wallet passphrase. Never commit real journal entries, documents or coordinates. Check current agency rules before relying on a season listing.

## Checks and deployment

- Run `cd tests && npm ci && npx playwright install chromium && npm test` for the browser suite.
- Run `sh scripts/build.sh` from the root to assemble the public files in dist/. This replaces the existing dist/ directory.
- Keep release markers and offline cache versions aligned in index.html, sw.js and the browser tests. See CHANGELOG.md for release history.
