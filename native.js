/* پل امن بین وب‌اپ و Activityهای پوسته اندروید؛ در مرورگر عادی استفاده نمی‌شود. */
export const APP_PACKAGE = 'com.kevinmehr.goldyab';

export function isAndroidApp() {
  return new URLSearchParams(location.search).get('app') === 'android'
    || document.referrer.startsWith(`android-app://${APP_PACKAGE}`);
}

export function androidAppUrl(host, parameter, value, fallbackUrl) {
  return `intent://${host}?${parameter}=${encodeURIComponent(value)}#Intent;scheme=goldyab;package=${APP_PACKAGE};S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end`;
}
