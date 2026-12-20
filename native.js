/* پل امن بین وب‌اپ و Activityهای پوسته اندروید؛ در مرورگر عادی استفاده نمی‌شود. */
export const APP_PACKAGE = 'com.kevinmehr.goldyab';

export function isAndroidApp() {
  const nativeLaunch = new URLSearchParams(location.search).get('app') === 'android'
    || document.referrer.startsWith(`android-app://${APP_PACKAGE}`);
  try {
    if (nativeLaunch) sessionStorage.setItem('goldyab.native', '1');
    return nativeLaunch || sessionStorage.getItem('goldyab.native') === '1';
  } catch (e) {
    return nativeLaunch;
  }
}

// برای لینک APK روی همه دستگاه‌های اندروید؛ نبودن برنامه با browser_fallback_url پوشش داده می‌شود.
export function isAndroidDevice() {
  return /Android/i.test(navigator.userAgent || '');
}

export function androidAppUrl(host, parameter, value, fallbackUrl, extra = {}) {
  const params = [[parameter, value], ...Object.entries(extra)].filter(([, v]) => v);
  const query = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return `intent://${host}?${query}#Intent;scheme=goldyab;package=${APP_PACKAGE};S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`;
}
