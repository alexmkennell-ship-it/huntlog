# Changelog

## v0.9.4

- Search journal entries across species, dates, states, locations and notes. Filtering no longer resets an unsaved entry.

## v0.9.3

- Separate owned gear and wishlist with editable seller, purchase/product URL and notes.
- Mark purchased moves a wishlist item into the packing checklist without duplicating it; it starts unchecked.
- Existing checklist records remain owned gear with their checked states intact. Both lists and metadata are included in journal/full backups and restored by this release. Earlier app versions do not preserve the new metadata when restoring a newer backup.
- Only normal HTTP(S) URLs are accepted; links are opened on demand and never fetched automatically. Lists are usable offline; external sites require connectivity.
- Restored and stored gear is tidied rather than rejected: a blank legacy name becomes "Unnamed item" and a stored link that isn't a normal web address moves into the notes, so existing backups keep restoring. New links entered in the form are still checked strictly.
- Export checks that this version can restore the records first. If not, it asks before downloading, names the file `huntlog-unverified-backup-…`, and doesn't count it as a full backup.
- Added gear regression tests. No changes to wallet encryption or recovery.

## v0.9.2

- Locked wallet: verify an existing encrypted backup using its own passphrase and explicitly replace the active vault. The previous ciphertext is retained in the same IndexedDB transaction; export retained wallets separately.
- Reset: explicitly create an empty wallet with a new passphrase while preserving prior ciphertext. This cannot decrypt a forgotten passphrase.
- Change passphrase while unlocked with current passphrase, fresh salt and IV, and verification before commit.
- Recheck wallet storage when reopening Licenses; distinguish stale unlock/create state and reject stale concurrent active-vault writes.
- Do not rerender an already-locked idle wallet when the file chooser backgrounds the app. Unlocked wallet still locks on background.
- Same vault schema and encryption, no changes to journal, photo or gear stores. Retained encrypted wallets occupy storage and are not included in the consolidated backup; export individually. Existing backups are compatible. No recovery key in this release. Safari and installed iOS app storage may differ; this supports manual transfer, not synchronization. Real iPhone tests required.

## v0.9.1 (2026-12-13)

### Changed
- **Faster launch on weak signal.** Page loads wait at most 3 seconds for the network, then open the cached app. The network copy still refreshes the cache in the background for up to 30 seconds. The worker only caches its own release of the page (never a sign-in page, error page or newer release) and only reads from its own cache.
- **Allowlisted Cloudflare build.** `wrangler.jsonc` now runs `scripts/build.sh` before every deploy. It rebuilds `dist/` from an explicit list of public app files, so docs, config, tests and any future files are never published, whatever the dashboard build command does first. `_headers` adds `nosniff`, `no-referrer`, frame blocking, a permissions policy, and `no-cache` for the page and service worker.
- **Home-screen icons.** Added a 180 px `apple-touch-icon` for iPhone and 192/512 px plus maskable icons for Android.
- **One-file backup.** "Back up everything" saves the journal, markers, outlines, gear, photos and the encrypted license wallet (still encrypted) in one file. If the wallet or photos can't be read, you're asked first, the file is named `huntlog-partial-backup-…`, and it doesn't count as a full backup. Home reminds you when any records exist (including gear-only or wallet-only devices) and no full backup has been downloaded in 14 days.
- **Restore with rollback.** A full restore writes the wallet, then the photos (one transaction), then the records. If a step fails with an error the app can catch, the earlier steps are undone and you're told nothing changed. Once everything is written, a failed photo-gallery refresh is reported as "restored" with a note, not as a failed restore. Photos on the device that don't belong to any restored entry can be removed or kept; you're asked.
- **Unlinked photos are backed up.** "Back up everything" includes photos whose journal entry no longer exists (counted in `unlinkedPhotos`), so a full backup leaves nothing on the device out. They are kept in the file but not re-imported on restore, because there's no entry to show them under.
- **Fix: journal photos didn't load after reopening the app** (present since v0.7). The gallery stayed on "Loading photos…" and photo counts were hidden until a new photo was saved. The Journal now loads photos when it opens.
- **Regression tests.** `tests/` holds a Playwright suite (16 tests) for backups, restore rollback, photo loading and the service worker.
- Version and offline cache bumped to v0.9.1 / `huntlog-shell-v10`.

### Data compatibility
No storage formats changed. The same localStorage keys (`huntlog-v1`, `huntlog-state-v1`, `huntlog-zones-v1`) and IndexedDB databases (`huntlog-journal-photos-v1`, `huntlog-private-wallet-v1`) are used at the same versions. One new key, `huntlog-last-full-backup`, stores the date of the last full backup. Journal-only and photo-only backups from v0.9 still restore.

### Known limitations
- Restore rollback is best-effort, not crash-safe. It covers errors the app catches. If the app is closed or crashes between the wallet, photo and record writes, or another HuntLog tab writes at the same time, the rollback can be interrupted and the stores can disagree. A durable recovery journal would fix this and is a later item.
- A full backup restores the wallet only on a device with no wallet yet; an existing wallet is kept and the backup's wallet is skipped (same rule as the existing wallet restore).
- Photos in a full backup are merged into what's on the device; photos whose journal entry isn't in the backup are skipped.
- Full backups contain readable waypoints, notes and photos. Only the wallet is encrypted.
- The backup date records when a full backup was *downloaded*; the browser can't confirm the file was saved.
- The cached app may answer first on slow connections, so a new release can take one extra launch to appear.
- The version string still lives in several places (`index.html` header, `RELEASE`/`SHELL_VERSION`, About text, `sw.js`) and must be bumped together.
- Season data still ends July 31, 2027 with no advance warning (tracked as a follow-up).
- Not changed, pending iPhone testing: the wallet may lock while attaching a photo, and PDF previews may be blank in the sandboxed frame.
