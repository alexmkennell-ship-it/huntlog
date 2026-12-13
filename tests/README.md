# HuntLog tests

```sh
cd tests
npm install
npx playwright test
```

Uses Chromium with iPhone 13 emulation and a local server (`server.js`) that can stall the page or pretend to serve a newer release. If Playwright's browser isn't installed, set `CHROMIUM_PATH` to a Chromium binary.
