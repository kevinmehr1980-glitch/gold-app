/* ذخیره‌سازی تنظیمات و نرخ زنده در localStorage */
import { state, LS_KEY, LS_LIVE, DEFAULTS } from './config.js';
import { validNumber, validTime, cloneData } from './util.js';

export function storageGet(key) {
  try { return localStorage.getItem(key); } catch (e) { state.storageWarning = true; return null; }
}
export function storageSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch (e) { state.storageWarning = true; return false; }
}
export function storageRemove(key) {
  try { localStorage.removeItem(key); } catch (e) { state.storageWarning = true; }
}

export function loadSettings() {
  const d = cloneData(DEFAULTS);
  try {
    const s = JSON.parse(storageGet(LS_KEY) || 'null');
    if (!s || typeof s !== 'object') return d;
    const n = (v, min, max, fallback) => validNumber(v, min, max) ?? fallback;
    // نسخه‌های قبلی مظنه (هر مثقال) ذخیره می‌کردند؛ همان را به قیمت گرم ۱۸ تبدیل می‌کنیم.
    const fromMazaneh = validNumber(s.mazaneh, 1, 1e12) != null
      ? (s.mazaneh / 4.6083) * (18 / 17) : null;
    d.geram18 = n(s.geram18, 1, 1e12, n(fromMazaneh, 1, 1e12, d.geram18));
    for (const k of ['ojrat', 'sood', 'tax', 'fee']) d[k] = n(s[k], 0, 100, d[k]);
    for (const k of Object.keys(d.coins)) d.coins[k] = n(s.coins && s.coins[k], 1, 1e12, d.coins[k]);
    d.geram18At = validTime(s.geram18At) ?? validTime(s.mazanehAt);
    if (typeof s.auto === 'boolean') d.auto = s.auto;
  } catch (e) { /* JSON خراب یا حافظه در دسترس نیست → مقادیر امن پیش‌فرض */ }
  return d;
}
export function saveSettings(s) { return storageSet(LS_KEY, JSON.stringify(s)); }

// نرخ ذخیره‌شده هم مانند ورودی خارجی اعتبارسنجی می‌شود.
export function normalizeLive(data) {
  if (!data || typeof data !== 'object') return null;
  const geram18 = validNumber(data.geram18, 1e6, 1e9);
  const at = validTime(data.at);
  if (geram18 == null || at == null) return null;
  const src = ['primary', 'backup-a', 'backup-b'].includes(data.src) ? data.src : 'unknown';
  const fx = {}, fxMeta = {};
  for (const k of ['usd', 'usdt', 'eur', 'gbp', 'aed']) {
    fx[k] = validNumber(data.fx && data.fx[k], 1e3, 1e7);
    const m = data.fxMeta && data.fxMeta[k];
    fxMeta[k] = {
      src: m && ['backup-a', 'backup-b', 'usdt', 'primary'].includes(m.src) ? m.src : 'unknown',
      at: m ? validTime(m.at) : null,
    };
  }
  // سکه‌های فایل نرخ اصلی (فروش/خرید)؛ فقط مقادیر معتبر نگه داشته می‌شوند
  let bbCoins = null;
  if (data.bbCoins && typeof data.bbCoins === 'object') {
    const coins = {};
    for (const k of ['emami', 'bahar', 'half', 'quarter', 'gram']) {
      const p = data.bbCoins[k];
      const sell = validNumber(p && p.sell, 1e6, 1e11);
      if (sell != null) coins[k] = { sell, buy: validNumber(p.buy, 1e6, 1e11) };
    }
    const bbAt = validTime(data.bbCoins.at);
    if (Object.keys(coins).length && bbAt != null) bbCoins = { ...coins, src: 'primary', at: bbAt };
  }
  const bbUsdBuy = validNumber(data.bbUsdBuy, 1e5, 1e7);
  return { geram18, coinEmami: validNumber(data.coinEmami, 1e7, 1e10),
    coinAt: validTime(data.coinAt) || at, fx, fxMeta, bbCoins, bbUsdBuy, src, at };
}
export function loadLive() {
  try { return normalizeLive(JSON.parse(storageGet(LS_LIVE) || 'null')); } catch (e) { return null; }
}
