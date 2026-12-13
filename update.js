/* نسخه برنامه، بررسی بروزرسانی از GitHub Releases و اعلان نسخه جدید (APK یا وب) */
import { APP_VERSION, APP_BUILD, RELEASE_API, UPDATE_EVERY_MS } from './config.js';
import { $ } from './util.js';
import { fa } from './format.js';

const IS_ANDROID_APP = new URLSearchParams(location.search).get('app') === 'android'
  || document.referrer.startsWith('android-app://com.kevinmehr.goldyab');

// در پوسته اندروید، Activity دانلود و نصب را باز می‌کند؛ بیرون آن دانلود مستقیم باقی می‌ماند.
export function androidUpdateUrl(apkUrl) {
  return `intent://update?url=${encodeURIComponent(apkUrl)}#Intent;scheme=goldyab;package=com.kevinmehr.goldyab;S.browser_fallback_url=${encodeURIComponent(apkUrl)};end`;
}

// نوار اعلان: برای APK به‌روزرسانی درون‌برنامه‌ای، برای نسخه وب دکمه بارگذاری مجدد
function showBanner(text, kind, url = '') {
  const nativeApk = kind === 'apk' && IS_ANDROID_APP;
  const link = $('banner-link');
  $('banner-text').textContent = text;
  link.hidden = kind !== 'apk';
  link.href = nativeApk ? androidUpdateUrl(url) : url;
  link.textContent = nativeApk ? 'به‌روزرسانی' : 'دریافت';
  if (nativeApk) link.removeAttribute('target');
  else link.target = '_blank';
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
      status.textContent = IS_ANDROID_APP
        ? `نسخه ${fa(latest)} آماده به‌روزرسانی درون‌برنامه‌ای است.`
        : `نسخه ${fa(latest)} آماده دریافت است.`;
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
