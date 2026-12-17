const AudioCache = (() => {
  const CACHE_NAME = 'topolify-audio-v1';

  function normalizeKey(url) {
    const u = new URL(url, location.href);
    return u.origin + u.pathname + '?id=' + (u.searchParams.get('id') || '');
  }

  async function cacheTrack(url, meta = {}) {
    try {
      const key = normalizeKey(url);
      const cache = await caches.open(CACHE_NAME);
      const existing = await cache.match(key);
      if (existing) return;
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) return;
      await cache.put(key, res.clone());
      const metaStore = await caches.open(CACHE_NAME + '-meta');
      await metaStore.put(key, new Response(JSON.stringify(meta)));
    } catch (e) {
      console.warn('cacheTrack failed', e);
    }
  }

  async function isCached(url) {
    const cache = await caches.open(CACHE_NAME);
    return !!(await cache.match(normalizeKey(url)));
  }

  async function listCached() {
    const cache = await caches.open(CACHE_NAME);
    const metaStore = await caches.open(CACHE_NAME + '-meta');
    const requests = await cache.keys();
    const items = [];
    for (const req of requests) {
      const res = await cache.match(req);
      const blob = await res.blob();
      const metaRes = await metaStore.match(req);
      const meta = metaRes ? await metaRes.json() : {};
      items.push({ key: req.url, size: blob.size, meta });
    }
    return items;
  }

  async function totalSize() {
    const items = await listCached();
    return items.reduce((sum, i) => sum + i.size, 0);
  }

  async function deleteCached(key) {
    const cache = await caches.open(CACHE_NAME);
    const metaStore = await caches.open(CACHE_NAME + '-meta');
    await cache.delete(key);
    await metaStore.delete(key);
  }

  async function clearAll() {
    await caches.delete(CACHE_NAME);
    await caches.delete(CACHE_NAME + '-meta');
  }

  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  return { cacheTrack, isCached, listCached, totalSize, deleteCached, clearAll, registerSW, normalizeKey };
})();

AudioCache.registerSW();
