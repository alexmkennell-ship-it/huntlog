# Changelog

## v0.9.1 (2026-12-13)

### Changed
- **Faster launch on weak signal.** Page loads wait at most 3 seconds for the network, then open the cached app. The network copy still refreshes the cache in the background, and only a real HuntLog page (never a sign-in or error page) is cached.
- **Cloudflare deploy fixed.** `wrangler.jsonc` pointed at `./dist`, which never existed, so `wrangler deploy` failed. It now serves the repo root; `.assetsignore` keeps README, PROJECT.md, CHANGELOG.md and config files from being published; `_headers` adds `nosniff`, `no-referrer`, frame blocking, a permissions policy, and `no-cache` for the page and service worker.
- **Home-screen icons.** Added a 180 px `apple-touch-icon` for iPhone and 192/512 px plus maskable icons for Android.
- **One-file backup.** "Back up everything" saves the journal, markers, outlines, gear, photos and the encrypted license wallet (still encrypted) in one file. Restore accepts this file or an older journal-only backup. Home shows a reminder when there's data and no full backup in 14 days.
- Version and offline cache bumped to v0.9.1 / `huntlog-shell-v10`.

### Data compatibility
No storage formats changed. The same localStorage keys (`huntlog-v1`, `huntlog-state-v1`, `huntlog-zones-v1`) and IndexedDB databases (`huntlog-journal-photos-v1`, `huntlog-private-wallet-v1`) are used at the same versions. One new key, `huntlog-last-full-backup`, stores the date of the last full backup. Journal-only and photo-only backups from v0.9 still restore.

### Known limitations
- A full backup restores the wallet only on a device with no wallet yet; an existing wallet is kept and the backup's wallet is skipped (same rule as the existing wallet restore).
- Photos in a full backup are merged, not replaced; photos whose journal entry isn't in the backup are skipped.
- Full backups contain readable waypoints, notes and photos. Only the wallet is encrypted.
- The cached app may answer first on slow connections, so a new release can take one extra launch to appear.
- The version string still lives in several places (`index.html` header, `RELEASE`/`SHELL_VERSION`, About text, `sw.js`) and must be bumped together.
- Not changed, pending iPhone testing: the wallet may lock while attaching a photo, and PDF previews may be blank in the sandboxed frame.
