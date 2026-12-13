// HuntLog offline shell.
// Keep RELEASE in sync with id="appVersion" and RELEASE/SHELL_VERSION in index.html.
const RELEASE = 'v0.9.1';
const CACHE = 'huntlog-shell-v10';
const SHELL = ['./', './manifest.webmanifest', './icon.svg', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
// How long a page load waits for the network before falling back to the cached app.
// Weak field signal often never fails outright, so without this the app can hang on launch.
const NETWORK_WAIT_MS = 3000;
const MARKER = 'id="appVersion">';

function sameOrigin(response) {
  return response.ok && !response.redirected && new URL(response.url).origin === self.location.origin;
}

// Only cache a real HuntLog page, never a sign-in or error page served in its place.
async function isAppShell(response, exactRelease) {
  const type = response.headers.get('content-type') || '';
  if (!sameOrigin(response) || !type.includes('text/html')) return false;
  const html = await response.clone().text();
  return exactRelease ? html.includes(MARKER + RELEASE + '</span>') : html.includes(MARKER);
}

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  for (const path of SHELL) {
    const request = new Request(path, { cache: 'reload', credentials: 'same-origin' });
    const response = await fetch(request);
    const ok = path === './' ? await isAppShell(response, true) : sameOrigin(response);
    if (!ok) throw Error('App shell unavailable or authentication required');
    await cache.put(request, response);
  }
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('huntlog-shell-') && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

async function refreshShell(request) {
  const response = await fetch(request);
  if (await isAppShell(response, false)) {
    const cache = await caches.open(CACHE);
    await cache.put('./', response.clone());
  }
  return response;
}

async function navigate(event) {
  const network = refreshShell(event.request);
  // Keep the background refresh alive even when the cached copy answers first.
  event.waitUntil(network.catch(() => {}));
  const cached = await caches.match('./');
  if (!cached) {
    return network.catch(() => new Response('HuntLog is offline. Connect and sign in to load the app first.', { status: 503, headers: { 'Content-Type': 'text/plain' } }));
  }
  const timeout = new Promise(resolve => setTimeout(resolve, NETWORK_WAIT_MS, null));
  const fresh = await Promise.race([network.catch(() => null), timeout]);
  return fresh || cached;
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(navigate(event));
    return;
  }
  const url = new URL(event.request.url);
  if (SHELL.some(path => url.pathname === new URL(path, self.registration.scope).pathname))
    event.respondWith(fetch(event.request).catch(async () => await caches.match(event.request) || Response.error()));
});
