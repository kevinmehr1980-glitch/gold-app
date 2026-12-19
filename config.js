/* ثابت‌ها و وضعیت مشترک اپ */
export const LS_KEY = 'goldyab.settings.v1';
export const LS_LIVE = 'goldyab.live.v1';
export const LS_PREV = 'goldyab.prev18.v1'; // گرم ۱۸ در دریافت قبلی، برای درصد تغییر
export const LS_ALERTS = 'goldyab.alerts.v1'; // آستانه‌های هشدار قیمت و وضعیت عبور
export const POP_URL = 'https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/popular.json';
// نرخ‌های bonbast.com که GitHub Actions هر ۱۰ دقیقه در همین ریپو کامیت می‌کند (کرال سمت مرورگر ممکن نیست)
export const BONBAST_URL = 'https://raw.githubusercontent.com/kevinmehr1980-glitch/gold-app/main/data/bonbast.json';
export const PRICETO_URL = 'https://api.priceto.day/v1/latest/irr/';
export const NOBITEX_URL = 'https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls';
// APP_BUILD باید با appVersionCode در twa/twa-manifest.json یکی باشد و با هر APK بالاتر برود
export const APP_VERSION = '1.0.9';
export const APP_BUILD = 9;
export const RELEASE_API = 'https://api.github.com/repos/kevinmehr1980-glitch/gold-app/releases/latest';
export const UPDATE_EVERY_MS = 6 * 60 * 60 * 1000;
export const LIVE_EVERY_MS = 15 * 60 * 1000;
export const USDT_EVERY_MS = 60 * 1000; // تتر ۲۴ ساعته است؛ هر دقیقه از نوبیتکس
// فایل bonbast تا این مدت پذیرفته می‌شود حتی اگر کرون GitHub دیر اجرا شده باشد (کهنگی در badge دیده می‌شود)
export const BONBAST_ACCEPT_MS = 12 * 60 * 60 * 1000;
// اگر فایل bonbast تازه‌تر از این نباشد و TGJU نرخ تازه‌تری داشته باشد، TGJU ترجیح داده می‌شود
export const BONBAST_FRESH_MS = 45 * 60 * 1000;
export const LIVE_ERROR_NETWORK = 'دریافت نرخ ناموفق بود؛ نرخ ذخیره‌شده، یا در نبود آن نرخ دستی، استفاده می‌شود';
export const LIVE_ERROR_STORAGE = 'نرخ دریافت شد، اما ذخیره آن ممکن نبود؛ پس از بستن صفحه پاک می‌شود';
export const LIVE_ERROR_INVALID = 'نرخ دریافت‌شده معتبر نبود؛ نرخ قبلی بدون تغییر حفظ شد';

export const DEFAULTS = {
  mazaneh: 114098000, mazanehAt: null,
  abshode: 34950000, abshodeMode: 'manual', abshodeAt: null,
  coins: { emami: 263320000, bahar: 260000000, baharOld: 258000000, half: 131000000, quarter: 108000000, gram: 39000000 },
  ojrat: 7, sood: 7, tax: 9, fee: 1,
  auto: true, // نرخ خودکار اینترنتی طلا؛ آب‌شده به‌صورت پیش‌فرض دستی باقی می‌ماند
};

// binding‌های ES module فقط‌خواندنی‌اند؛ وضعیت قابل‌تغییر داخل این شیء نگهداری می‌شود.
export const state = {
  S: null, // تنظیمات کاربر
  LIVE: null, // آخرین نرخ زنده‌ی ذخیره‌شده
  liveError: '',
  liveBusy: false,
  usdtBusy: false,
  lastLiveAttempt: 0,
  storageWarning: false,
  coinGroup: 'cbi',
  coinKey: 'emami',
  alerts: null, // هشدارهای قیمت (alerts.js)
};
