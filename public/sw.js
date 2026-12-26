// CheckBlitz service worker: lets the site install as an app and keeps working without internet.
// Pages: network first (so logins and updates always win), saved copy when it is still the same, when offline, or when no answer comes.
// Engines, pieces and puzzle data: kept after the first download. API calls: never cached.
const VERSION = '9b2eeacbd24a';
// What the big files are: a mark of the contents (it changes with them) and the size in KB as it is sent. Filled in by tools/build.mjs.
const FILES = {"/engine/stockfish-19-lite-single.js":["2ecba87750",10],"/engine/stockfish-19-lite-single.wasm":["ee4f115bdb",1190],"/data/openings.json":["598e00c265",118],"/data/human-book.json":["9041857530",554],"/data/legend-openings.json":["843e49a34d",69],"/data/puzzles/r0400.json":["826059f649",59],"/data/puzzles/r0500.json":["98b003ffa0",60],"/data/puzzles/r0600.json":["90df5cdbf5",60],"/data/puzzles/r0700.json":["92a2140fe6",61],"/data/puzzles/r0800.json":["5442e08c2c",62],"/data/puzzles/r0900.json":["6f2dfd4e9c",62],"/data/puzzles/r1000.json":["07c3cf3473",63],"/data/puzzles/r1100.json":["e001862072",64],"/data/puzzles/r1200.json":["97c155d505",65],"/data/puzzles/r1300.json":["4a3c10da48",65],"/data/puzzles/r1400.json":["f7354da450",65],"/data/puzzles/r1500.json":["0cd5f0677b",66],"/data/puzzles/r1600.json":["cb8c8abce4",66],"/data/puzzles/r1700.json":["614adb0b5f",67],"/data/puzzles/r1800.json":["225dd66eef",68],"/data/puzzles/r1900.json":["f37ec83f5a",67],"/data/puzzles/r2000.json":["5fd7b6a63c",68],"/data/puzzles/r2100.json":["7b4415855e",69],"/data/puzzles/r2200.json":["a9a01b23db",70],"/data/puzzles/r2300.json":["8e084613f9",69],"/data/puzzles/r2400.json":["bf32b0d3c8",69],"/data/puzzles/r2500.json":["0f368051a2",70],"/data/puzzles/r2600.json":["b14484b566",69],"/data/puzzles/r2700.json":["54c91d0363",69],"/data/puzzles/r2800.json":["469f829ab1",46],"/data/puzzles/r2900.json":["d09e981e94",29],"/data/lang/de.js":["b2a1e76398",21],"/data/lang/hi.js":["b3c4cf567f",31],"/data/lang/it.js":["982a4c9911",20],"/data/lang/ta.js":["0f2e02b256",37],"/data/lang/whats-new-de.js":["42a6fadf36",21],"/data/lang/whats-new-hi.js":["7ade20a4ec",31],"/data/lang/whats-new-it.js":["5384094f2e",20],"/data/lang/whats-new-ta.js":["5dee11deca",37],"/data/fonts/baloo-2-devanagari.woff2":["dc3626ee31",109],"/data/fonts/baloo-thambi-2.woff2":["094b4f1f3b",36],"/data/fonts/gloock.woff2":["9389ada8d3",26],"/data/fonts/hanken-grotesk.woff2":["e9201eddf1",34],"/data/fonts/icons.woff2":["1f27404e00",29],"/pieces/brass/":["cdff912a53",0],"/pieces/cburnett/":["367d9a31f0",0],"/pieces/celtic/":["91451bfde2",0],"/pieces/chessnut/":["55b3503a04",0],"/pieces/fantasy/":["8a23d62973",0],"/pieces/firi/":["5dbab86f0c",0],"/pieces/islands/":["890a0c0fb1",0],"/pieces/kiwen-suwi/":["4e9d81e4d3",0],"/pieces/merida/":["f711f1aca0",0],"/pieces/origami/":["d2923b46b0",0],"/pieces/papercut/":["7f4a105b01",0],"/pieces/pirates/":["1638e7529b",0],"/pieces/reef/":["e454e48634",0],"/pieces/rhosgfx/":["f03abeb7d0",0],"/pieces/shapes/":["faee368d75",0],"/pieces/spatial/":["e991522e45",0],"/pieces/totoy/":["045be7cbb3",0]};
const PAGES = 'rr-pages-v1';
const ASSETS = 'rr-assets-' + VERSION;
const PRECACHE = [
  '/engine/stockfish-19-lite-single.js', '/engine/stockfish-19-lite-single.wasm',
  '/manifest.webmanifest', '/icons/icon-192.png?v=5deb8b7e', '/icons/apple-touch-icon.png?v=5deb8b7e',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    // Asked for afresh: files may come from the browser's own cache for a day, and an old one kept now would stay for good.
    try {
      const c = await caches.open(ASSETS);
      await carryOver(c);
      for (const p of PRECACHE) if (!await c.match(p)) await c.add(new Request(p, { cache: 'no-cache' }));
    }
    catch (err) {
      // Bad internet. If an older version is here with its engine, keep that one: this version then isn't used yet, and
      // the browser tries it again later. Taking over now would throw the only engine away (see activate).
      if ((await caches.keys()).some(k => k.startsWith('rr-assets-') && k !== ASSETS)) { await caches.delete(ASSETS); throw err; }
    }
    await self.skipWaiting();
  })());
});
// Files that are the same in the new version go along, so an update doesn't fetch the engine and the puzzles again.
const markOf = path => (FILES[path] || FILES[path.slice(0, path.lastIndexOf('/') + 1)] || [])[0];
async function carryOver(c) {
  await c.put('/__marks', new Response(JSON.stringify(FILES)));
  for (const k of await caches.keys()) if (k.startsWith('rr-assets-') && k !== ASSETS) {
    const old = await caches.open(k), was = await old.match('/__marks').then(r => (r ? r.json() : {}));
    for (const req of await old.keys()) {
      const path = new URL(req.url).pathname, before = was[path] || was[path.slice(0, path.lastIndexOf('/') + 1)];
      // The words of a language go along once more after they changed: saved pages still ask for the old ones.
      const words = path.startsWith('/data/lang/') && before && new URL(req.url).search === '?v=' + before[0];
      if (before && (before[0] === markOf(path) || words) && !await c.match(req)) await c.put(req, await old.match(req));
    }
  }
}
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('rr-assets-') && k !== ASSETS) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Shown for a page that isn't on this device: src/offline.html if that is, or else this.
const OFFLINE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CheckBlitz · no internet</title><body style="font-family:system-ui;background:#24121a;color:#f7ece4;padding:32px;max-width:520px;margin:auto">
<h2>♜ No internet</h2><p>This page isn’t on this device yet. Open it once with internet, and next time it can open without.</p>
<p><a href="/board" style="color:#dba85a">Go to the board</a></p><script>addEventListener('online', () => location.reload())</script></body>`;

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
const keyFor = url => url.origin + (url.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/');
const PATIENCE = 8000; // a phone in a tunnel says it is online while nothing comes: then the saved copy, after this long
async function getPage(request, key, saved) {
  const res = await freshPage(request, saved);
  if (version(res) && version(res) === version(saved)) return res; // already kept
  // Only keep real pages, not the login redirect or the logged-out landing page.
  if (res.ok && !res.redirected && res.type === 'basic' && !res.headers.get('x-public-page')) {
    const copy = res.clone();
    caches.open(PAGES).then(c => c.put(key, copy)).catch(() => {});
  }
  return res;
}
async function pageFirst(e) {
  const request = e.request, url = new URL(request.url), key = keyFor(url);
  const saved = await caches.open(PAGES).then(c => c.match(key)).catch(() => null);
  try {
    // The saved copy goes to the comparison and, if it comes to that, to the screen: each needs its own.
    const fresh = getPage(request, key, saved && saved.clone());
    e.waitUntil(fresh.catch(() => {})); // also when the answer comes too late for now: it is there next time
    return await (saved ? Promise.race([fresh, new Promise(r => setTimeout(r, PATIENCE, saved))]) : fresh);
  } catch (err) {
    const c = await caches.open(PAGES), help = await c.match(url.origin + '/offline');
    if (url.pathname === '/' && help) return Response.redirect('/offline'); // what can be played now, not a choice of pages that don't open
    if (saved) return saved;
    if (help) return new Response(help.body, { status: 503, headers: help.headers });
    if (url.pathname === '/' && await c.match(url.origin + '/board')) return Response.redirect('/board');
    return new Response(OFFLINE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
}
async function cacheFirst(request) {
  const c = await caches.open(ASSETS);
  const hit = await c.match(request);
  if (hit) return hit;
  let res;
  try { res = await fetch(new Request(request, { cache: 'no-cache' })); } // not an older one from the browser's own cache: it is kept from here on
  catch (err) {
    // No internet: other words of the same language are better than none.
    const near = new URL(request.url).pathname.startsWith('/data/lang/') && await c.match(request, { ignoreSearch: true });
    if (near) return near;
    throw err;
  }
  if (res.ok && res.type === 'basic') c.put(request, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') { e.respondWith(pageFirst(e)); return; }
  if (url.pathname.startsWith('/engine/') || url.pathname.startsWith('/data/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/pieces/') || url.pathname === '/manifest.webmanifest') {
    e.respondWith(cacheFirst(req));
  }
});

// ------------------------------------------------ getting ready for a time without internet (src/offline-kit.js asks for it)
// { do: 'list', rating, pieces, lang, trip } -> what is needed: [{ path, kb, have }].  { do: 'keep', path } -> true once it is here.
const puzzleFile = r => `/data/puzzles/r${String(Math.min(2900, Math.max(400, Math.floor(r / 100) * 100))).padStart(4, '0')}.json`;
function kitFor({ rating = 1200, pieces, lang, trip }) {
  const near = trip ? [0, -100, 100, -200, 200, -300, 300] : [0, -100, 100], fonts = Object.keys(FILES).filter(p => p.startsWith('/data/fonts/') && !p.includes('baloo'));
  const files = ['/engine/stockfish-19-lite-single.js', '/engine/stockfish-19-lite-single.wasm', ...fonts, ...near.map(d => puzzleFile(rating + d))];
  if (pieces && FILES[`/pieces/${pieces}/`]) for (const c of 'wb') for (const p of 'KQRBNP') files.push(`/pieces/${pieces}/${c}${p}.svg`);
  if (lang && FILES[`/data/lang/${lang}.js`]) { files.push(`/data/lang/${lang}.js?v=${FILES[`/data/lang/${lang}.js`][0]}`); if (FONT_OF[lang]) files.push(FONT_OF[lang]); }
  // The bots' human openings, and the puzzle of the day for the next days (src/daily.js takes it from these files).
  if (trip) files.push('/data/openings.json', '/data/human-book.json', ...[1300, 1400, 1500, 1600, 1700, 1800].map(puzzleFile));
  return [...new Set(files)];
}
const FONT_OF = { hi: '/data/fonts/baloo-2-devanagari.woff2', ta: '/data/fonts/baloo-thambi-2.woff2' };
const KIT_PAGES = { '/offline': 40, '/board': 155, '/puzzles': 60 }, TRIP_PAGES = { ...KIT_PAGES, '/two-players': 45 }; // KB, about
async function listKit(ask) {
  const pages = await caches.open(PAGES), files = await caches.open(ASSETS), pageList = ask.trip ? TRIP_PAGES : KIT_PAGES;
  return Promise.all([
    ...Object.entries(pageList).map(async ([path, kb]) => ({ path, kb, page: true, have: !!await pages.match(self.location.origin + path) })),
    ...kitFor(ask).map(async path => { const p = path.split('?')[0]; return { path, kb: FILES[p] ? FILES[p][1] : 2, have: !!await files.match(path) }; }),
  ]);
}
async function keep(path) {
  if (path in TRIP_PAGES) {
    const c = await caches.open(PAGES), key = self.location.origin + path, saved = await c.match(key);
    const res = await fetch(path, { headers: { accept: 'text/html', 'x-for-later': '1', ...(version(saved) ? { 'x-have-page': version(saved) } : {}) }, credentials: 'same-origin', redirect: 'manual', cache: 'no-store' });
    if (res.headers.get('x-page-same')) return true;
    if (!res.ok || !version(res)) return !!saved; // logged out, say: what is here stays
    await c.put(key, res); return true;
  }
  const c = await caches.open(ASSETS);
  if (await c.match(path)) return true;
  if (!FILES[path.split('?')[0]] && !markOf(path)) return false;
  await c.add(new Request(path, { cache: 'no-cache' })); return true;
}
self.addEventListener('message', e => {
  const m = e.data || {}, port = e.ports[0];
  if (!port || !['list', 'keep'].includes(m.do)) return;
  e.waitUntil((m.do === 'list' ? listKit(m) : keep(m.path)).then(r => port.postMessage(r), () => port.postMessage(null)));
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
