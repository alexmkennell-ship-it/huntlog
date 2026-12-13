# HuntLog v0.1

Illinois-first, mobile-first hunting companion. Static HTML/JS PWA with no build step or dependency installation.

## Run locally

Clone the repository. From its root run `python -m http.server 8080`, then open http://localhost:8080. Service workers and GPS require HTTPS or localhost. For iPhone use an HTTPS deployment, open in Safari, then Share > Add to Home Screen. Private GitHub Pages availability depends on account/organization plan; public deployments expose the app code, not device-local records. Do not commit personal information, licenses, or hunting coordinates.

## Implemented in this prototype

- GPS waypoint capture with accuracy, external map links
- On-demand Open-Meteo weather, wind, pressure, sunrise/sunset; last forecast cached with timestamp
- Text-only starter field-care guides for ten species; some share instructions by animal category
- Official regulation links (verify against current rules before each hunt)
- Sighting and harvest log, gear checklist, license expiration reminders
- Local browser storage, JSON backup export, offline app shell after initial online load

## Roadmap

- [ ] Validate source URLs and detailed harvest content against authoritative references; add original illustrations, identification, processing and recipes
- [ ] Date- and county-specific season rules with source versions, verified dates, and stale-data warnings
- [ ] Map tiles, boundary drawing/import, offline maps, pin editing and accuracy checks
- [ ] Moon phases, forecast history and optional alerts
- [ ] Photo attachments, statistics, search, edit and backup import
- [ ] Secure license document storage; verify what qualifies as legal proof
- [ ] Storage resilience and migration, accessibility, automated tests, Safari installation and offline testing

## Data handling

Personal records are stored in localStorage; no account or sync. GPS coordinates are sent to Open-Meteo only when fetching weather (rounded to three decimal places); external map links include full pin coordinates. Browser storage can be cleared. Export backups and protect them. The application is not a substitute for official regulations, landowner permission, surveying, or food-safety advice.
