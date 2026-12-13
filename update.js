/* نسخه برنامه، بررسی بروزرسانی از GitHub Releases و اعلان نسخه جدید (APK یا وب) */
import { APP_VERSION, APP_BUILD, RELEASE_API, UPDATE_EVERY_MS } from './config.js';
import { $ } from './util.js';
import { fa } from './format.js';

// نوار اعلان: برای APK لینک دریافت، برای نسخه وب دکمه بارگذاری مجدد
function showBanner(text, kind, url = '') {
  $('banner-text').textContent = text;
  $('banner-link').hidden = kind !== 'apk';
  $('banner-link').href = url;
  $('banner-reload').hidden = kind !== 'web';
  $('banner').hidden = false;
}

export async function checkUpdate() {
  const status = $('update-status');
  status.textContent = 'در حال بررسی…';
  try {
    const res = await fetch(RELEASE_API, { cache: 'no-store' });
    if (!res.ok) throw new Error('http-' + res.status);
    const rel = await res.json();
    const m = /^apk-v(\d+)$/.exec(rel.tag_name || '');
    const latest = m ? Number(m[1]) : 0;
    const asset = (rel.assets || []).find(a => /\.apk$/i.test(a.name));
    if (latest > APP_BUILD && asset) {
      showBanner(`نسخه اندروید ${fa(latest)} منتشر شده است.`, 'apk', asset.browser_download_url);
      status.textContent = `نسخه ${fa(latest)} آماده دریافت است.`;
    } else {
      status.textContent = 'نسخه شما به‌روز است.';
    }
  } catch (e) {
    status.textContent = 'بررسی بروزرسانی ممکن نبود؛ اتصال اینترنت را بررسی کنید.';
  }
}

// وقتی Service Worker نسخه تازه‌ای فعال می‌کند، کاربر برای بارگذاری آن دعوت می‌شود
function watchWebUpdate() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) showBanner('نسخه تازه برنامه آماده است.', 'web');
  });
}

export function initUpdate() {
  $('app-version').textContent = fa(APP_VERSION);
  watchWebUpdate();
  $('update-check').addEventListener('click', checkUpdate);
  $('banner-close').addEventListener('click', () => { $('banner').hidden = true; });
  $('banner-reload').addEventListener('click', () => location.reload());
  checkUpdate();
  setInterval(checkUpdate, UPDATE_EVERY_MS);
}
