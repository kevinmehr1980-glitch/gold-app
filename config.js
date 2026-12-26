/* ثابت‌ها و وضعیت مشترک اپ */
import { FRESHNESS } from './freshness-core.js';
export const LS_KEY = 'goldyab.settings.v1';
export const LS_LIVE = 'goldyab.live.v1';
export const LS_PREV = 'goldyab.prev18.v1'; // گرم ۱۸ در دریافت قبلی، برای درصد تغییر
export const LS_ALERTS = 'goldyab.alerts.v1'; // آستانه‌های هشدار قیمت و وضعیت عبور
export const LS_PORTFOLIO = 'goldyab.portfolio.v1'; // سبدهای محلی، تراکنش‌ها و قفل (فاز ۷)
export const BACKUP_A_URL = 'https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/popular.json';
// نرخ‌های لحظه‌ای که GitHub Actions هر ۱۰ دقیقه در همین ریپو کامیت می‌کند
export const RATES_URL = 'https://raw.githubusercontent.com/kevinmehr1980-glitch/gold-app/main/data/rates.json';
export const HISTORY_URL = 'https://raw.githubusercontent.com/kevinmehr1980-glitch/gold-app/main/data/history.json';
export const BACKUP_B_URL = 'https://api.priceto.day/v1/latest/irr/';
export const USDT_URL = 'https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls';
// APP_BUILD باید با appVersionCode در twa/twa-manifest.json یکی باشد و با هر APK بالاتر برود
export const APP_VERSION = '1.0.18';
export const APP_BUILD = 18;
export const RELEASE_API = 'https://api.github.com/repos/kevinmehr1980-glitch/gold-app/releases/latest';
export const LICENSE_URL = 'https://amin.ovh/goldyab/license.php';
// کلید عمومی امضای مجوز (SPKI DER، base64). کلید خصوصی فقط بیرون از مخزن/روی سرور است.
export const LICENSE_PUBLIC_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAp6iKhLSSmacY5YgCrKa9GmKSaHb/qiCvSYqHXNf/8T+nu4eCegJMLV3qdUO0Odb2WuL+u/RclKZ4Is2BBlOzJo/PFA870GPpi502SOeCqyGcOp/xNaUuAEXqnauVGS979zne2Xma+GCiPOqpxw5qS2PNt1t5L11aJojhDXtx3I4rVMI2IS0MsS4LQKrir/ZCbUZmkrPPHA8tH3okTyqeZXLcUr/7ZkJASAQv3xg+v0XY7rRGQMTQ2tX/RnAVMn7FFC8t6Z1ksm26U2ZtsVNTaFJosRKrTZtgNK4t/NDkzwIRfCq34pYdS4Y38qGw2rTXlwIcjhWPUxbmxITocuwVNwIDAQAB';
export const UPDATE_EVERY_MS = 6 * 60 * 60 * 1000;
export const LIVE_EVERY_MS = 15 * 60 * 1000;
export const USDT_EVERY_MS = 60 * 1000; // تتر ۲۴ ساعته است؛ هر دقیقه به‌روز می‌شود
// فایل نرخ تا این مدت پذیرفته می‌شود حتی اگر کرون GitHub دیر اجرا شده باشد (کهنگی در badge دیده می‌شود)
export const RATES_ACCEPT_MS = FRESHNESS.RATES_ACCEPT_MS;
export const ALERT_MAX_AGE_MS = FRESHNESS.ALERT_MAX_AGE_MS;
export const LIVE_ERROR_NETWORK = 'نرخ تازه نیامد؛ نرخ ذخیره‌شده استفاده می‌شود و اگر نبود، نرخ دستی.';
export const LIVE_ERROR_STORAGE = 'نرخ آمد اما ذخیره نشد؛ با بستن صفحه از بین می‌رود.';
export const LIVE_ERROR_INVALID = 'نرخ تازه منطقی نبود؛ نرخ قبلی دست‌نخورده ماند.';
export const LIVE_ERROR_OLDER = 'نرخ تازه از نرخ فعلی قدیمی‌تر بود؛ نرخ قبلی دست‌نخورده ماند.';

export const DEFAULTS = {
  geram18: 24846000, geram18At: null,
  coins: { emami: 253000000, bahar: 245000000, half: 131000000, quarter: 72500000, gram: 36000000 },
  ojrat: 7, sood: 7, tax: 9, fee: 1,
  auto: true,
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
  portfolio: null, // سبدهای محلی و تراکنش‌ها (portfolio.js)
  chartRange: '7d', // بازه نمودار و تحلیل‌های فاز ۸ (chart.js/analytics.js)
};
