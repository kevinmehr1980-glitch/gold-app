/* منطق خالص اعتبارسنجی و مهاجرت تنظیمات/نرخ ذخیره‌شده — بدون DOM برای تست در Node */

export function validNumber(v, min, max) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}

export function validTime(v) {
  return Number.isFinite(v) && v > Date.UTC(2020, 0, 1) && v < Date.now() + 86400000 ? v : null;
}

function clone(value) {
  return typeof structuredClone === 'function'
    ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}

// اگر نسخه قبلی فقط مظنه ذخیره کرده بود، نرخ دستی با مقدار پیش‌فرض تمیز شروع می‌شود.
export function normalizeSettings(raw, defaults) {
  const d = clone(defaults);
  if (!raw || typeof raw !== 'object') return d;
  const n = (v, min, max, fallback) => validNumber(v, min, max) ?? fallback;
  const hasGeram18 = validNumber(raw.geram18, 1, 1e12) != null;
  d.geram18 = n(raw.geram18, 1, 1e12, d.geram18);
  for (const k of ['ojrat', 'sood', 'tax', 'fee']) d[k] = n(raw[k], 0, 100, d[k]);
  for (const k of Object.keys(d.coins)) d.coins[k] = n(raw.coins && raw.coins[k], 1, 1e12, d.coins[k]);
  d.geram18At = hasGeram18 ? validTime(raw.geram18At) : null;
  if (typeof raw.auto === 'boolean') d.auto = raw.auto;
  return d;
}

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
  return {
    geram18, mithqal: validNumber(data.mithqal, 1e6, 1e10), coinEmami: validNumber(data.coinEmami, 1e7, 1e10),
    coinAt: validTime(data.coinAt) || at, fx, fxMeta, bbCoins, bbUsdBuy, src, at,
  };
}
