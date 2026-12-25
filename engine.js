/* =========================================================
 * موتور محاسبه طلا و سکه — مستقل از رابط کاربری
 * همه محاسبه‌ها بر پایه قیمت هر گرم طلای ۱۸ عیار است.
 * این فایل هیچ وابستگی به DOM ندارد و در مرورگر و Node اجرا می‌شود.
 * ========================================================= */

'use strict';

// واحد پایه پول: همه محاسبه‌ها به تومان‌اند؛ هر تومان = ۱۰ ریال.
const MONEY = Object.freeze({
  BASE: 'toman',
  RIAL_PER_TOMAN: 10,
});

// قواعد نمایش/گرد کردن: محاسبه‌ها گرد نمی‌شوند؛ فقط نمایش مبالغ خرید/فروش تا هزار تومان گرد می‌شود.
const ROUNDING = Object.freeze({
  MONEY_DISPLAY_STEP: 1000,
  MONEY_DISPLAY_MODE: 'nearest',
  WEIGHT_DECIMALS: 4,
});

// فهرست وزن‌های رایج سکه پارسیان (سوت)؛ هر ۱۰۰۰ سوت = ۱ گرم طلای ۱۸ عیار.
const PERSIAN_SOTS = Object.freeze([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500]);

// نسخه‌های ضرایب. برای تغییر آینده ضرایب، یک نسخه جدید با effectiveFrom اضافه کنید
// و نسخه‌های قبلی را دست‌نخورده نگه دارید تا نتیجه محاسبات تاریخی عوض نشود.
const COEFFICIENT_DEFS = Object.freeze([
  Object.freeze({
    id: 'v1',
    effectiveFrom: Date.UTC(2020, 0, 1),
    CONST: Object.freeze({
      MESGHAL_GRAMS: 4.6083,   // هر مثقال = ۴٫۶۰۸۳ گرم
      MAZANEH_KARAT: 17,       // مظنه بر مبنای طلای ۱۷ عیار است
      KARAT: 18,               // عیار مبنای همه محاسبه‌ها
      OUNCE_GRAMS: 31.1035,    // یک اونس تروی
    }),
    COINS: Object.freeze({
      emami:   Object.freeze({ title: 'سکه امامی (طرح جدید)', weight: 8.133,   purity: 0.900 }),
      bahar:   Object.freeze({ title: 'سکه بهار آزادی (طرح جدید)', weight: 8.133, purity: 0.900 }),
      half:    Object.freeze({ title: 'نیم سکه', weight: 4.0665,  purity: 0.900 }),
      quarter: Object.freeze({ title: 'ربع سکه', weight: 2.03325, purity: 0.900 }),
      gram:    Object.freeze({ title: 'سکه گرمی', weight: 1.0,    purity: 0.900 }),
    }),
    PARSIAN_PURITY: 0.75,
  }),
]);

function parsiDigits(n) {
  return String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

function buildCoefficients(def) {
  const parsian = {};
  for (const sot of PERSIAN_SOTS) {
    parsian['p' + sot] = Object.freeze({
      title: 'سکه پارسیان ' + parsiDigits(sot) + ' سوت',
      weight: sot / 1000,
      purity: def.PARSIAN_PURITY,
    });
  }
  const coins = {};
  for (const [key, value] of Object.entries(def.COINS)) coins[key] = Object.freeze({ ...value });
  return Object.freeze({
    id: def.id,
    effectiveFrom: def.effectiveFrom,
    CONST: def.CONST,
    COINS: Object.freeze(coins),
    PARSIAN: Object.freeze(parsian),
  });
}

const COEFFICIENT_VERSIONS = Object.freeze(COEFFICIENT_DEFS.map(buildCoefficients));
const LATEST_COEFFICIENTS = COEFFICIENT_VERSIONS[COEFFICIENT_VERSIONS.length - 1];

// خروجی‌های ثابت برای سازگاری با کد فعلی؛ آخرین نسخه ضرایب را نشان می‌دهند.
const CONST = LATEST_COEFFICIENTS.CONST;
const COINS = LATEST_COEFFICIENTS.COINS;
const PARSIAN = LATEST_COEFFICIENTS.PARSIAN;

/**
 * نسخه ضرایب معتبر در زمان مشخص را برمی‌گرداند.
 * اگر زمان قبل از اولین نسخه باشد، اولین نسخه برگردانده می‌شود.
 */
function coefficientsAt(ms = Date.now(), versions = COEFFICIENT_VERSIONS) {
  const list = (Array.isArray(versions) && versions.length ? versions : COEFFICIENT_VERSIONS)
    .filter(v => v && Number.isFinite(v.effectiveFrom));
  if (!list.length) return LATEST_COEFFICIENTS;
  let chosen = null;
  for (const v of list) {
    if (v.effectiveFrom <= ms && (!chosen || v.effectiveFrom >= chosen.effectiveFrom)) chosen = v;
  }
  if (chosen) return chosen;
  return list.slice().sort((a, b) => a.effectiveFrom - b.effectiveFrom)[0];
}

function resolveCoefficients(opts) {
  if (opts && opts.coeff) return opts.coeff;
  const at = opts && Number.isFinite(opts.at) ? opts.at : Date.now();
  return coefficientsAt(at, opts && opts.versions);
}

/* ---------- واحد پول و گرد کردن ---------- */
function rialToToman(rial) {
  return rial / MONEY.RIAL_PER_TOMAN;
}

function tomanToRial(toman) {
  return toman * MONEY.RIAL_PER_TOMAN;
}

function convertMoney({ amount, from = 'toman', to = 'toman' }) {
  if (!Number.isFinite(amount)) return NaN;
  if (from !== 'toman' && from !== 'rial') return NaN;
  if (to !== 'toman' && to !== 'rial') return NaN;
  const toman = from === 'rial' ? rialToToman(amount) : amount;
  return to === 'rial' ? tomanToRial(toman) : toman;
}

function roundTo(value, step = 1) {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return NaN;
  return Math.round(value / step) * step;
}

function roundMoneyDisplay(value) {
  return roundTo(value, ROUNDING.MONEY_DISPLAY_STEP);
}

function roundWeight(value) {
  if (!Number.isFinite(value)) return NaN;
  const factor = 10 ** ROUNDING.WEIGHT_DECIMALS;
  return Math.round(value * factor) / factor;
}

/* ---------- تبدیل عیار ---------- */
function karatToPurity(karat) {
  return karat / 24;
}

function purityToKarat(purity) {
  return purity * 24;
}

// قیمت هر گرم در عیار دیگر از روی قیمت گرم ۱۸ عیار (فقط برای محاسبات داخلی؛ UI همچنان ۱۸ عیار است).
function priceForKarat({ geram18, karat, baseKarat = 18 }) {
  if (!(baseKarat > 0) || !Number.isFinite(geram18) || !Number.isFinite(karat)) return NaN;
  return geram18 * (karat / baseKarat);
}

/**
 * تبدیل مظنه (قیمت هر مثقال ۱۷ عیار) به قیمت هر گرم ۱۸ عیار.
 * گرم ۱۸ = (مظنه ÷ ۴٫۶۰۸۳) × (۱۸ ÷ ۱۷)
 */
function ratesFromMazaneh(mazaneh, opts = {}) {
  const c = resolveCoefficients(opts).CONST;
  const geram18 = (mazaneh / c.MESGHAL_GRAMS) * (c.KARAT / c.MAZANEH_KARAT);
  return { geram18, mazaneh };
}

/** نرخ پایه از قیمت هر گرم ۱۸ عیار */
function ratesFromGeram18(geram18) {
  return { geram18 };
}

/**
 * محاسبه خرید طلا از صرافی (طلای نو ۱۸ عیار).
 * ojratPct و soodPct درصد هستند (مثلاً ۷ یعنی ۷٪).
 * مالیات فقط روی (اجرت + سود) اعمال می‌شود، نه روی ارزش ذاتی طلا.
 * عرف بازار: سود فروشنده روی (ارزش طلا + اجرت) محاسبه می‌شود.
 */
function buyGold({ weight, geram18, ojratPct, soodPct, taxPct }) {
  const base = weight * geram18;              // ارزش ذاتی
  const ojrat = base * (ojratPct / 100);      // اجرت ساخت
  const sood = (base + ojrat) * (soodPct / 100); // سود فروشنده
  const tax = (ojrat + sood) * (taxPct / 100);   // مالیات ارزش افزوده
  const total = base + ojrat + sood + tax;
  return {
    perGram: geram18, base, ojrat, sood, tax, total,
    perGramTotal: weight > 0 ? total / weight : 0,
  };
}

/** با X تومان چند گرم طلای ۱۸ عیار می‌شود خرید؟ (حالت معکوس خرید صرافی) */
function gramsForBudget({ budget, geram18, ojratPct, soodPct, taxPct }) {
  const factor = 1 + (ojratPct / 100)
    + ((1 + ojratPct / 100) * (soodPct / 100))
    + ((ojratPct / 100 + (1 + ojratPct / 100) * (soodPct / 100)) * (taxPct / 100));
  const perGramTotal = geram18 * factor;
  return { grams: perGramTotal > 0 ? budget / perGramTotal : 0, perGramTotal };
}

/**
 * محاسبه فروش طلای ۱۸ عیار به صرافی.
 * ارزش = وزن × نرخ هر گرم ۱۸ عیار؛ اجرت صرافی (feePct) کسر می‌شود.
 */
function sellGold({ weight, geram18, feePct }) {
  const value = weight * geram18;
  const fee = value * (feePct / 100);
  const net = value - fee;
  return { value, fee, net, netPerGram: weight > 0 ? net / weight : 0 };
}

/** قیمت سکه پارسیان بر اساس سوت (هر ۱۰۰۰ سوت = ۱ گرم طلای ۱۸ عیار) */
function parsianPrice(geram18, sot) {
  return geram18 * (sot / 1000);
}

/**
 * محاسبه خرید سکه.
 * ارزش طلای هر سکه بر پایه قیمت گرم ۱۸ عیار = وزن × (خلوص ÷ ۰٫۷۵) × نرخ گرم ۱۸
 * مبلغ کل = قیمت بازار × تعداد
 */
function coinDeal({ price, count, coinKey, geram18, at, versions, coeff }) {
  const c = resolveCoefficients({ at, versions, coeff });
  const coin = c.COINS[coinKey] || c.PARSIAN[coinKey];
  const purity18 = c.CONST.KARAT / 24;
  const intrinsicEach = coin.weight * (coin.purity / purity18) * geram18;
  const intrinsic = intrinsicEach * count;
  const total = price * count;
  return { title: coin.title, intrinsicEach, intrinsic, total };
}

/** تبدیل واحدهای بازار: مثقال، گرم، سوت (هر ۱۰۰۰ سوت = ۱ گرم) */
function convertUnits({ value, from, to, at, versions, coeff }) {
  const c = resolveCoefficients({ at, versions, coeff }).CONST;
  const toGram = { gram: 1, mesghal: c.MESGHAL_GRAMS, sot: 0.001 };
  const grams = value * (toGram[from] || 1);
  const out = { gram: grams / 1, mesghal: grams / c.MESGHAL_GRAMS, sot: grams / 0.001 };
  return out[to];
}

// خروجی برای Node (تست) و مرورگر
const API = {
  MONEY, ROUNDING, CONST, COINS, PARSIAN, PERSIAN_SOTS, COEFFICIENT_VERSIONS,
  coefficientsAt, rialToToman, tomanToRial, convertMoney, roundTo, roundMoneyDisplay, roundWeight,
  karatToPurity, purityToKarat, priceForKarat,
  ratesFromMazaneh, ratesFromGeram18, buyGold, gramsForBudget, sellGold, parsianPrice, coinDeal, convertUnits,
};
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (typeof window !== 'undefined') window.GoldEngine = API;
