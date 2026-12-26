/* کش فایل‌های هم‌مبدأ برای PWA؛ APIها از کش سرویس‌ورکر عبور نمی‌کنند */
const CACHE = 'goldyab-v66';
const MODULES = ['./app.js?v=39', './design-core.js', './config.js', './freshness-core.js', './util.js', './storage.js', './storage-core.js', './format.js', './format-core.js', './input.js', './rates.js', './net.js', './render.js', './chart.js', './coin.js', './portfolio-core.js', './portfolio.js', './analytics-core.js', './analytics.js', './live.js', './settings.js', './ui.js', './icons.js', './alerts.js', './alerts-core.js', './share.js', './update.js', './update-core.js', './native.js'];
const TRIAL = ['./trial.html', './trial.js?v=17', './trial-core.js', './license-core.js', './trial.css?v=2', './trial-manifest.json'];
const ASSETS = ['./', './index.html', ...TRIAL, './styles.css?v=30', './engine.js?v=11', ...MODULES, './manifest.json',
  './fonts/Abar-VF.woff2', './fonts/AbarFaNum-VF.woff2', './fonts/AbarNoEn-VF.woff2',
  './fonts/Abar-VF.woff', './fonts/AbarFaNum-VF.woff', './fonts/AbarNoEn-VF.woff',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './images/intro.webp', './data/rates.json', './data/history.json'];

// فایل‌های اصلی نصب را می‌سازند؛ دارایی‌های اختیاری (فونت/آیکون) تنها به بقیه‌ی نصب لطمه نزنند.
const REQUIRED = ['./', './index.html', ...TRIAL, './styles.css?v=30', './engine.js?v=11', ...MODULES, './manifest.json'];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(REQUIRED);
    await Promise.all(ASSETS.filter(a => !REQUIRED.includes(a)).map(a => c.add(a).catch(() => {})));
    await self.skipWaiting();
  })());
});
// اعلان هشدار قیمت: کلیک، پنجره‌ی باز برنامه را فعال یا برنامه را باز می‌کند.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list =>
    list.length ? list[0].focus() : self.clients.openWindow('./')));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function fetchAndCache(request, event, timeoutMs = 0) {
  const ctrl = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(request, ctrl ? { signal: ctrl.signal } : undefined);
    if (res.ok && res.type === 'basic') {
      event.waitUntil(caches.open(CACHE).then(c => c.put(request, res.clone())).catch(() => {}));
    }
    return res;
  } finally { if (timer) clearTimeout(timer); }
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    // ناوبری تازه است، اما شبکه کند نباید ورود به اپ را نامحدود متوقف کند.
    e.respondWith((async () => {
      try { return await fetchAndCache(e.request, e, 4000); }
      catch (err) {
        const cached = await caches.match(e.request, { ignoreSearch: true });
        if (cached) return cached;
        const isTrial = url.pathname.endsWith('/trial.html');
        const shell = await caches.match(isTrial ? './trial.html' : './index.html');
        return shell || Response.error();
      }
    })());
    return;
  }
  // نسخه و شماره ساخت باید همیشه تازه باشند؛ در غیر این صورت نسخه قدیمی و اعلان به‌روزرسانی اشتباه باقی می‌ماند.
  if (url.pathname.endsWith('/config.js')) {
    e.respondWith((async () => {
      try { return await fetchAndCache(e.request, e, 4000); }
      catch (err) { return (await caches.match(e.request)) || Response.error(); }
    })());
    return;
  }
  // دارایی‌های نسخه‌دار از کش سریع خوانده می‌شوند؛ URL جدید یعنی واکشی و کش نسخه جدید.
  e.respondWith((async () => {
    const cached = await caches.match(e.request);
    if (cached) return cached;
    try { return await fetchAndCache(e.request, e); }
    catch (err) { return Response.error(); }
  })());
});
