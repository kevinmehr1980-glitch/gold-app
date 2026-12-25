/* قواعد مشترک تازگی و اعتبارسنجی نرخ — بدون DOM؛ آینه این قواعد در PHP و Java نیز هست */
export const FRESHNESS = Object.freeze({
  MAX_FUTURE_MS: 10 * 60 * 1000,        // حداکثر جلو بودن زمان منبع از ساعت دستگاه
  RATES_ACCEPT_MS: 12 * 60 * 60 * 1000, // پنجره پذیرش نمایشی/جایگزینی منبع
  ALERT_MAX_AGE_MS: 60 * 60 * 1000,     // نرخ کهنه‌تر از این هرگز هشدار نمی‌سازد
});

// بازه‌های مجاز هر دارایی (تومان) — هم‌ارز assetها در MariaDB و Java
export const RANGES = Object.freeze({
  gold18: Object.freeze([1e6, 1e9]),
  mithqal: Object.freeze([1e6, 1e10]),
  usd: Object.freeze([1e5, 1e7]),
  usd_buy: Object.freeze([1e5, 1e7]),
  eur: Object.freeze([1e5, 1e7]),
  gbp: Object.freeze([1e5, 1e7]),
  aed: Object.freeze([1e4, 1e7]),
  coin_emami: Object.freeze([1e6, 1e11]),
  coin_emami_buy: Object.freeze([1e6, 1e11]),
  coin_bahar: Object.freeze([1e6, 1e11]),
  coin_bahar_buy: Object.freeze([1e6, 1e11]),
  coin_half: Object.freeze([1e6, 1e11]),
  coin_half_buy: Object.freeze([1e6, 1e11]),
  coin_quarter: Object.freeze([1e6, 1e11]),
  coin_quarter_buy: Object.freeze([1e6, 1e11]),
  coin_gram: Object.freeze([1e6, 1e11]),
  coin_gram_buy: Object.freeze([1e6, 1e11]),
  usdt: Object.freeze([1e4, 1e7]),
});

export function validInRange(value, range) {
  const bounds = typeof range === 'string' ? RANGES[range] : range;
  if (!bounds || !Number.isFinite(value)) return false;
  return value >= bounds[0] && value <= bounds[1];
}

export function isAcceptableTime(at, now = Date.now(), maxAgeMs = FRESHNESS.RATES_ACCEPT_MS) {
  if (!Number.isFinite(at) || !Number.isFinite(now) || !Number.isFinite(maxAgeMs)) return false;
  if (at > now + FRESHNESS.MAX_FUTURE_MS) return false;
  return now - at <= maxAgeMs;
}

export function isAlertFresh(at, now = Date.now()) {
  return isAcceptableTime(at, now, FRESHNESS.ALERT_MAX_AGE_MS);
}

// نرخ تازه نباید نرخ فعلی را با داده قدیمی‌تر جایگزین کند
export function shouldReplaceLive(prev, next) {
  if (!next || !Number.isFinite(next.at) || !validInRange(next.geram18, 'gold18')) return false;
  if (!prev || !Number.isFinite(prev.at)) return true;
  return next.at >= prev.at;
}

// آیا قیمت این آیتم برای بررسی هشدار تازه و معتبر است؟
export function isAlertPriceFresh(live, key, now = Date.now()) {
  if (!live) return false;
  if (key === 'gold') {
    return isAlertFresh(live.at, now) && validInRange(live.geram18, 'gold18');
  }
  if (key === 'coin') {
    const at = live.bbCoins && Number.isFinite(live.bbCoins.at)
      ? live.bbCoins.at
      : (Number.isFinite(live.coinAt) ? live.coinAt : live.at);
    return isAlertFresh(at, now) && validInRange(live.coinEmami, 'coin_emami');
  }
  return false;
}
