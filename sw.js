const VERSION = 'v7';
const SHELL = 'topolify-shell-' + VERSION;
const ART = 'topolify-art-' + VERSION;
const scope = self.registration.scope;
const u = (p) => new URL(p, scope).href;

const FIXED = ['offline.html', 'manifest.json', 'assets/img/icon-192.png', 'assets/img/icon-512.png',
  'assets/img/logo-mark.svg', 'assets/img/favicon.svg', 'assets/img/default-art.svg', 'assets/img/apple-touch-icon.png'];

async function precacheShell() {
  const cache = await caches.open(SHELL);
  await cache.addAll(FIXED.map(u)).catch(() => {});
  try {
    const res = await fetch(u('index.php'), { cache: 'reload', credentials: 'same-origin' });
    if (!res.ok) return;
    const html = await res.clone().text();
    await cache.put(u('index.php'), res);
    const urls = new Set();
    for (const m of html.matchAll(/(?:href|src)="(assets\/[^"]+)"/g)) urls.add(u(m[1].replace(/&amp;/g, '&')));
    await Promise.all([...urls].map(async (url) => {
      try {
        const r = await fetch(url);
        if (!r.ok) return;
        await cache.put(url, r.clone());
        if (url.includes('/vendor/') && url.includes('.css')) {
          const css = await r.text();
          const base = new URL(url);
          for (const f of css.matchAll(/url\(["']?([^)"']+\.woff2)[^)"']*["']?\)/g)) {
            const furl = new URL(f[1], base).href;
            const fr = await fetch(furl).catch(() => null);
            if (fr && fr.ok) await cache.put(furl, fr);
          }
        }
      } catch (e) { }
    }));
  } catch (e) { }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL, ART]);
    for (const k of await caches.keys()) {
      if ((k.startsWith('topolify-static') || k.startsWith('topolify-shell') || k.startsWith('topolify-art')) && !keep.has(k)) {
        await caches.delete(k);
      }
    }
    await self.clients.claim();
  })());
});

async function networkFirstPage(request) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(request);
    const reqUrl = new URL(request.url);
    if (res.ok && /(\/|index\.php)$/.test(reqUrl.pathname)) cache.put(u('index.php'), res.clone());
    return res;
  } catch (e) {
    return (await cache.match(request))
      || (await cache.match(u('index.php')))
      || (await cache.match(u('offline.html')))
      || Response.error();
  }
}

async function cacheFirst(request, cacheName, ignoreSearch = false) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request, { ignoreSearch });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(request);
  const net = fetch(request).then((res) => { if (res.ok) cache.put(request, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.includes('/admin/')) return;
  if (req.headers.has('range')) return;

  if (req.mode === 'navigate') { event.respondWith(networkFirstPage(req)); return; }

  if (url.pathname.endsWith('/api/art.php')) {
    event.respondWith(url.searchParams.has('v') ? cacheFirst(req, ART) : fetch(req));
    return;
  }
  if (url.pathname.includes('/api/')) return;

  if (url.pathname.includes('/assets/')) {
    event.respondWith(url.searchParams.has('v') ? cacheFirst(req, SHELL, false) : staleWhileRevalidate(req));
    return;
  }
  if (url.pathname.endsWith('/manifest.json')) event.respondWith(staleWhileRevalidate(req));
});
