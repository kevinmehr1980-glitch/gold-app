/* نسخه برنامه، بررسی بروزرسانی از GitHub Releases و اعلان نسخه جدید (APK یا وب) */
import { APP_VERSION, APP_BUILD, RELEASE_API, UPDATE_EVERY_MS } from './config.js';
import { $ } from './util.js';
import { fa } from './format.js';
import { isAndroidApp, androidAppUrl } from './native.js';
import { verifyReleaseUpdate } from './update-core.js';

const IS_ANDROID_APP = isAndroidApp();
// فقط داخل پوسته اندروید به‌روزرسان native؛ در مرورگر گوشی لینک مستقیم APK داده می‌شود تا
// نسخه‌های قدیمی که به‌روزرسانشان کار نمی‌کند وسط راه نیفتند.
const CAN_USE_NATIVE_UPDATE = IS_ANDROID_APP;
const launchParams = new URLSearchParams(location.search);
// نسخه ۸ پارامتر ساخت ندارد؛ از ۹ به بعد APK مقدار واقعی خودش را در startUrl می‌دهد.
const requestedBuild = Number(launchParams.get('native_build'));
const INSTALLED_BUILD = IS_ANDROID_APP ? (Number.isInteger(requestedBuild) && requestedBuild > 0 ? requestedBuild : 8) : APP_BUILD;
const requestedVersion = launchParams.get('native_version') || '';
const INSTALLED_VERSION = IS_ANDROID_APP
  ? (/^\d+\.\d+\.\d+$/.test(requestedVersion) ? requestedVersion : '1.0.8') : APP_VERSION;

// آینه APK روی GitHub Pages (همان دامنه وب‌اپ) برای وقتی دانلود از GitHub Releases در دسترس نیست.
const APK_MIRROR_BASE = 'https://kevinmehr1980-glitch.github.io/gold-app/apk/';
const APK_RAW_BASE = 'https://raw.githubusercontent.com/kevinmehr1980-glitch/gold-app/main/apk/';

// در پوسته اندروید، Activity دانلود و نصب را باز می‌کند؛ بیرون آن دانلود مستقیم باقی می‌ماند.
export function androidUpdateUrl(apkUrl, assetName = '', sha = '') {
  const mirror = assetName ? APK_MIRROR_BASE + assetName : '';
  const raw = assetName ? APK_RAW_BASE + assetName : '';
  const extra = {};
  if (mirror) extra.mirror = mirror;
  if (raw) extra.raw = raw;
  if (sha) extra.sha = String(sha).replace(/^sha256:/, '');
  return androidAppUrl('update', 'url', apkUrl, apkUrl, extra);
}

// نوار اعلان: برای APK به‌روزرسانی درون‌برنامه‌ای، برای نسخه وب دکمه بارگذاری مجدد
function showBanner(text, kind, url = '', assetName = '', sha = '') {
  const nativeApk = kind === 'apk' && CAN_USE_NATIVE_UPDATE;
  const link = $('banner-link');
  $('banner-text').textContent = text;
  link.hidden = kind !== 'apk';
  link.href = nativeApk ? androidUpdateUrl(url, assetName, sha) : url;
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
    const checked = verifyReleaseUpdate(rel, INSTALLED_BUILD);
    if (checked.update) {
      const update = checked.update;
      showBanner(`نسخه ${fa(update.build)} طلایاب اومده.`, 'apk', update.url, update.name, update.sha256);
      status.textContent = CAN_USE_NATIVE_UPDATE
        ? `نسخه ${fa(update.build)} آماده است؛ از همین‌جا به‌روزرسانی کنید.`
        : `نسخه ${fa(update.build)} آماده دانلود است.`;
    } else if (['asset-missing', 'duplicate-asset', 'digest-missing', 'digest-invalid', 'url-not-allowed'].includes(checked.reason)) {
      // نسخه جدید هست ولی بسته/اثر انگشت/نشانی آن تأیید نشد؛ هرگز لینک نصب پیشنهاد نمی‌شود.
      $('banner').hidden = true;
      status.textContent = 'نسخه تازه اطلاعات امنیتی کامل ندارد؛ فعلاً به‌روزرسانی پیشنهاد نمی‌شود.';
    } else {
      status.textContent = 'نسخه‌تان به‌روز است.';
    }
  } catch (e) {
    status.textContent = 'چک کردن نسخه جدید نشد؛ اتصال اینترنت را ببینید.';
  }
}

// وقتی Service Worker نسخه تازه‌ای فعال می‌کند، کاربر برای بارگذاری آن دعوت می‌شود
function watchWebUpdate() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) showBanner('نسخه تازه آمده؛ برای دیدنش بارگذاری کنید.', 'web');
  });
}

export function initUpdate() {
  $('app-version').textContent = fa(INSTALLED_VERSION);
  watchWebUpdate();
  // تریال و نسخه کامل یک شناسه بسته دارند؛ به‌روزرسانی APK محدودیت تریال را برمی‌دارد
  if (location.pathname.endsWith('/trial.html')) {
    $('update-check').hidden = true;
    return;
  }
  $('update-check').addEventListener('click', checkUpdate);
  $('banner-close').addEventListener('click', () => { $('banner').hidden = true; });
  $('banner-reload').addEventListener('click', () => location.reload());
  checkUpdate();
  setInterval(checkUpdate, UPDATE_EVERY_MS);
}
