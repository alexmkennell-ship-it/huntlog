# Changelog

## v0.9.1 (2026-12-13)

### Changed
- **Faster launch on weak signal.** Page loads wait at most 3 seconds for the network, then open the cached app. The network copy still refreshes the cache in the background for up to 30 seconds. The worker only caches its own release of the page (never a sign-in page, error page or newer release) and only reads from its own cache.
- **Allowlisted Cloudflare build.** `wrangler.jsonc` now runs `scripts/build.sh` before every deploy. It rebuilds `dist/` from an explicit list of public app files, so docs, config, tests and any future files are never published, whatever the dashboard build command does first. `_headers` adds `nosniff`, `no-referrer`, frame blocking, a permissions policy, and `no-cache` for the page and service worker.
- **Home-screen icons.** Added a 180 px `apple-touch-icon` for iPhone and 192/512 px plus maskable icons for Android.
- **One-file backup.** "Back up everything" saves the journal, markers, outlines, gear, photos and the encrypted license wallet (still encrypted) in one file. If the wallet or photos can't be read, you're asked first, the file is named `huntlog-partial-backup-…`, and it doesn't count as a full backup. Home reminds you when any records exist (including gear-only or wallet-only devices) and no full backup has been downloaded in 14 days.
- **All-or-nothing restore.** A full restore writes the wallet, then the photos (one transaction), then the records. If any step fails, the earlier steps are undone and you're told nothing changed. Photos on the device that don't belong to any restored entry can be removed or kept; you're asked.
- **Regression tests.** `tests/` holds a Playwright suite (13 tests) for backups, restore rollback and the service worker. 9 of them fail on the first v0.9.1 commit and all pass now.
- Version and offline cache bumped to v0.9.1 / `huntlog-shell-v10`.

### Data compatibility
No storage formats changed. The same localStorage keys (`huntlog-v1`, `huntlog-state-v1`, `huntlog-zones-v1`) and IndexedDB databases (`huntlog-journal-photos-v1`, `huntlog-private-wallet-v1`) are used at the same versions. One new key, `huntlog-last-full-backup`, stores the date of the last full backup. Journal-only and photo-only backups from v0.9 still restore.

### Known limitations
- A full backup restores the wallet only on a device with no wallet yet; an existing wallet is kept and the backup's wallet is skipped (same rule as the existing wallet restore).
- Photos in a full backup are merged into what's on the device; photos whose journal entry isn't in the backup are skipped.
- Full backups contain readable waypoints, notes and photos. Only the wallet is encrypted.
- The backup date records when a full backup was *downloaded*; the browser can't confirm the file was saved.
- The cached app may answer first on slow connections, so a new release can take one extra launch to appear.
- The version string still lives in several places (`index.html` header, `RELEASE`/`SHELL_VERSION`, About text, `sw.js`) and must be bumped together.
- Season data still ends July 31, 2027 with no advance warning (tracked as a follow-up).
- Not changed, pending iPhone testing: the wallet may lock while attaching a photo, and PDF previews may be blank in the sandboxed frame.
