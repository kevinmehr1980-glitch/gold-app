/* کش فایل‌های هم‌مبدأ برای PWA؛ APIها از کش سرویس‌ورکر عبور نمی‌کنند */
const CACHE = 'goldyab-v15';
const ASSETS = ['./', './index.html', './styles.css?v=10', './engine.js?v=6', './app.js?v=14', './manifest.json',
  './fonts/Abar-VF.woff2', './fonts/AbarFaNum-VF.woff2', './fonts/AbarNoEn-VF.woff2',
  './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res.ok && res.type === 'basic') {
        e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, res.clone())).catch(() => {}));
      }
      return res;
    } catch (err) {
      const cached = await caches.match(e.request);
      if (cached) return cached;
      if (e.request.mode === 'navigate') {
        const shell = await caches.match('./index.html');
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});
