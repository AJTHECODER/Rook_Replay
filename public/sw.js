// CheckBlitz service worker: lets the site install as an app and keeps working without internet.
// Pages: network first (so logins and updates always win), saved copy when it is still the same or when offline.
// Engines, pieces and puzzle data: kept after the first download. API calls: never cached.
const VERSION = '5d176a383281';
const PAGES = 'rr-pages-v1';
const ASSETS = 'rr-assets-' + VERSION;
const PRECACHE = [
  '/engine/stockfish-19-lite-single.js', '/engine/stockfish-19-lite-single.wasm',
  '/manifest.webmanifest', '/icons/icon-192.png?v=5deb8b7e', '/icons/apple-touch-icon.png?v=5deb8b7e',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    try { await (await caches.open(ASSETS)).addAll(PRECACHE); }
    catch (err) {
      // Bad internet. If an older version is here with its engine, keep that one: this version then isn't used yet, and
      // the browser tries it again later. Taking over now would throw the only engine away (see activate).
      if ((await caches.keys()).some(k => k.startsWith('rr-assets-') && k !== ASSETS)) { await caches.delete(ASSETS); throw err; }
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('rr-assets-') && k !== ASSETS) await caches.delete(k);
    await self.clients.claim();
  })());
});

const OFFLINE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CheckBlitz · offline</title><body style="font-family:system-ui;background:#fff6e2;color:#123a5c;padding:32px;max-width:520px;margin:auto">
<h2>♜ You're offline</h2><p>This page hasn't been opened on this device yet, so there's no saved copy.
Open it once while you're online and it will work offline next time.</p><p><a href="/board" style="color:#0e6f82">Go to the board</a></p></body>`;

// The page as it is on the site now. With a saved copy, only its version is sent along: the site answers "still the same"
// (see samePage in src/worker.js) and the copy is used, instead of sending the whole page again.
const version = res => res && res.headers.get('x-page-version');
async function freshPage(request, saved) {
  // Coming from another website: that visit is counted by where it came from, which only the browser itself can send.
  // The Pro page also depends on what is sent along with it (the payment window), so it always comes fresh.
  if (!version(saved) || request.method !== 'GET' || new URL(request.url).pathname === '/pro' || (request.referrer && !request.referrer.startsWith(self.location.origin + '/'))) return fetch(request);
  const res = await fetch(request.url, { headers: { accept: 'text/html', 'x-have-page': version(saved) }, credentials: 'same-origin', mode: 'same-origin', redirect: 'manual', referrer: request.referrer, cache: 'no-store' });
  return res.headers.get('x-page-same') ? new Response(saved.body, saved) : res; // a new one, so the page has the address that was asked for
}
async function pageFirst(request) {
  const url = new URL(request.url);
  const key = url.origin + (url.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/');
  const saved = await caches.open(PAGES).then(c => c.match(key)).catch(() => null);
  try {
    const res = await freshPage(request, saved);
    if (version(res) && version(res) === version(saved)) return res; // already kept
    // Only keep real pages, not the login redirect or the logged-out landing page.
    if (res.ok && !res.redirected && res.type === 'basic' && !res.headers.get('x-public-page')) {
      const copy = res.clone();
      caches.open(PAGES).then(c => c.put(key, copy)).catch(() => {});
    }
    return res;
  } catch (e) {
    const c = await caches.open(PAGES);
    if (url.pathname === '/' && await c.match(url.origin + '/board')) return Response.redirect('/board'); // the opening screen isn't kept, but the board works offline
    return saved ||
      new Response(OFFLINE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
}
async function cacheFirst(request) {
  const c = await caches.open(ASSETS);
  const hit = await c.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') c.put(request, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') { e.respondWith(pageFirst(req)); return; }
  if (url.pathname.startsWith('/engine/') || url.pathname.startsWith('/data/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/pieces/') || url.pathname === '/manifest.webmanifest') {
    e.respondWith(cacheFirst(req));
  }
});

// Notifications, only for people who switched them on. The daily puzzle reminder carries no data at all: it just means
// "today's puzzle is ready". The other kind means "it's your move" and carries the game's address, encrypted, so the push
// service can't read it. It names nobody and shows no move: it can appear on a locked screen.
// Every push must show something, or Safari takes the permission away.
self.addEventListener('push', e => {
  let d = {};
  try { d = (e.data && e.data.json()) || {}; } catch (err) {}
  if (d.kind === 'turn' && /^[\w-]{6,20}$/.test(d.game)) {
    e.waitUntil(self.registration.showNotification('♟️ It’s your move', {
      body: d.start ? 'Your game has started, and you go first. Tap to play.' : 'Your opponent has moved. Tap to open the game.',
      icon: '/icons/icon-192.png?v=5deb8b7e', badge: '/icons/favicon-32.png?v=5deb8b7e', tag: 'turn-' + d.game, renotify: true,
      data: { url: '/play/' + d.game, own: true },
    }));
    return;
  }
  e.waitUntil(self.registration.showNotification('♟️ Your daily puzzle is ready', {
    body: 'A new CheckBlitz puzzle is waiting for you. Can you solve it?',
    icon: '/icons/icon-192.png?v=5deb8b7e', badge: '/icons/favicon-32.png?v=5deb8b7e', tag: 'daily-puzzle', renotify: false,
    data: { url: '/puzzles?mode=daily' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { url = '/puzzles?mode=daily', own } = e.notification.data || {};
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // A game opens where it is already open, or else by itself: another tab may have a game or a puzzle going.
    if (own) { const c = all.find(c => new URL(c.url).pathname === url); return c ? c.focus() : self.clients.openWindow(url); }
    for (const c of all) { if ('focus' in c) { await c.focus(); if ('navigate' in c) return c.navigate(url); return; } }
    return self.clients.openWindow(url);
  })());
});
