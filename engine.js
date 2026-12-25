/* =========================================================
 * موتور محاسبه طلا و سکه — مستقل از رابط کاربری
 * همه محاسبه‌ها بر پایه قیمت هر گرم طلای ۱۸ عیار است.
 * این فایل هیچ وابستگی به DOM ندارد و در مرورگر و Node اجرا می‌شود.
 * ========================================================= */

'use strict';

// ثابت‌های بازار ایران
const CONST = {
  MESGHAL_GRAMS: 4.6083,   // هر مثقال = ۴٫۶۰۸۳ گرم
  MAZANEH_KARAT: 17,       // مظنه بر مبنای طلای ۱۷ عیار است
  KARAT: 18,               // عیار مبنای همه محاسبه‌ها
  OUNCE_GRAMS: 31.1035,    // یک اونس تروی
};

// مشخصات سکه‌های بانک مرکزی: وزن کل (گرم) و خلوص (عیار ÷ ۱۰۰۰)
const COINS = {
  emami:      { title: 'سکه امامی (طرح جدید)', weight: 8.133,   purity: 0.900 },
  bahar:      { title: 'سکه بهار آزادی (طرح جدید)', weight: 8.133, purity: 0.900 },
  baharOld:   { title: 'سکه بهار آزادی (طرح قدیم)', weight: 8.064, purity: 0.900 },
  half:       { title: 'نیم سکه', weight: 4.0665,  purity: 0.900 },
  quarter:    { title: 'ربع سکه', weight: 2.03325, purity: 0.900 },
  gram:       { title: 'سکه گرمی', weight: 1.0,    purity: 0.900 },
};

/**
 * تبدیل مظنه (قیمت هر مثقال ۱۷ عیار) به قیمت هر گرم ۱۸ عیار.
 * گرم ۱۸ = (مظنه ÷ ۴٫۶۰۸۳) × (۱۸ ÷ ۱۷)
 */
function ratesFromMazaneh(mazaneh) {
  const geram18 = (mazaneh / CONST.MESGHAL_GRAMS) * (CONST.KARAT / CONST.MAZANEH_KARAT);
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

/** فهرست وزن‌های رایج سکه پارسیان (سوت) */
const PERSIAN_SOTS = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500];

// سکه‌های پارسیان: وزن طلای ۱۸ عیار = سوت ÷ ۱۰۰۰ گرم، خلوص ۰٫۷۵
const PARSIAN = {};
for (const sot of PERSIAN_SOTS) {
  PARSIAN['p' + sot] = {
    title: 'سکه پارسیان ' + String(sot).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]) + ' سوت',
    weight: sot / 1000,
    purity: 0.75,
  };
}

/**
 * محاسبه خرید سکه.
 * ارزش طلای هر سکه بر پایه قیمت گرم ۱۸ عیار = وزن × (خلوص ÷ ۰٫۷۵) × نرخ گرم ۱۸
 * مبلغ کل = قیمت بازار × تعداد
 */
function coinDeal({ price, count, coinKey, geram18 }) {
  const c = COINS[coinKey] || PARSIAN[coinKey];
  const intrinsicEach = c.weight * (c.purity / 0.75) * geram18;
  const intrinsic = intrinsicEach * count;
  const total = price * count;
  return { title: c.title, intrinsicEach, intrinsic, total };
}

/** تبدیل واحدهای بازار: مثقال، گرم، سوت (هر ۱۰۰۰ سوت = ۱ گرم) */
function convertUnits({ value, from, to }) {
  const toGram = { gram: 1, mesghal: CONST.MESGHAL_GRAMS, sot: 0.001 };
  const grams = value * (toGram[from] || 1);
  const out = { gram: grams / 1, mesghal: grams / CONST.MESGHAL_GRAMS, sot: grams / 0.001 };
  return out[to];
}

// خروجی برای Node (تست) و مرورگر
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CONST, COINS, PARSIAN, PERSIAN_SOTS, ratesFromMazaneh, ratesFromGeram18, buyGold, gramsForBudget, sellGold, parsianPrice, coinDeal, convertUnits };
}
if (typeof window !== 'undefined') {
  window.GoldEngine = { CONST, COINS, PARSIAN, PERSIAN_SOTS, ratesFromMazaneh, ratesFromGeram18, buyGold, gramsForBudget, sellGold, parsianPrice, coinDeal, convertUnits };
}
