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

// فرضیات قابل نمایش هر ماشین‌حساب (فاز ۶). متن‌ها کوتاه و بدون ادعای منبع بازار هستند.
const CALC_ASSUMPTIONS = Object.freeze({
  made: Object.freeze([
    'طلای نو ۱۸ عیار؛ ارزش طلا = وزن × نرخ گرم ۱۸.',
    'اجرت ساخت و سود روی درصدهای واردشده و مالیات فقط روی اجرت + سود است.',
  ]),
  used: Object.freeze([
    'طلای دست دوم ۱۸ عیار؛ بدون اجرت، سود و مالیات.',
    'کسری توافقی از ارزش پایه طلا (وزن × نرخ گرم ۱۸) کم می‌شود.',
  ]),
  melted: Object.freeze([
    'طلای آب‌شده ۱۸ عیار؛ بدون اجرت، سود و مالیات.',
    'کسری آب‌شدن/عیارسنجی از ارزش پایه طلا (وزن × نرخ گرم ۱۸) کم می‌شود.',
  ]),
  exchange: Object.freeze([
    'طلای قدیم و جدید هر دو ۱۸ عیار هستند.',
    'طلای قدیم با نرخ پایه گرم ۱۸ منهای کسری توافقی ارزش‌گذاری می‌شود؛ اجرت قبلی در اعتبار قدیم لحاظ نمی‌شود.',
    'طلای جدید با اجرت، سود و مالیات کامل محاسبه می‌شود؛ مابه‌التفاوت مثبت پرداختی مشتری و منفی برگشتی به اوست.',
  ]),
  coinTheoretical: Object.freeze([
    'ارزش نظری هر سکه = وزن سکه × (خلوص ÷ ۰٫۷۵) × نرخ گرم ۱۸.',
    'وزن و خلوص از ضرایب تاریخ‌دار همان زمان محاسبه گرفته می‌شود.',
  ]),
  coinBubble: Object.freeze([
    'حباب هر سکه = قیمت بازار − ارزش نظری هر سکه.',
    'درصد حباب نسبت به ارزش نظری محاسبه می‌شود؛ این مقدار فقط در موتور است و در رابط نمایش داده نمی‌شود.',
  ]),
  coinBreakEven: Object.freeze([
    'قیمت سربه‌سر گرم ۱۸ نرخی است که ارزش نظری هر سکه پس از کسر کارمزد فروش برابر قیمت خرید شود.',
    'حباب در نقطه سربه‌سر صفر فرض می‌شود؛ کارمزد فروش بیرون از قیمت بازار اعمال می‌شود.',
  ]),
  goldBreakEven: Object.freeze([
    'قیمت سربه‌سر گرم ۱۸ برای طلای ساخته‌شده = هزینه تمام‌شده هر گرم ÷ (۱ − کارمزد فروش).',
    'فرض می‌شود طلای ساخته‌شده بعداً با نرخ گرم ۱۸ و کارمزد فروش واردشده فروخته شود.',
  ]),
});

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

/* ---------- ماشین‌حساب‌های تکمیلی فاز ۶ (همه ۱۸ عیار) ---------- */
function isCalcNumber(value, min = 0, max = Infinity) {
  return Number.isFinite(value) && value >= min && value <= max;
}
function isCalcPct(value) {
  return isCalcNumber(value, 0, 100);
}
function invalidCalc(kind, fields, error) {
  const out = {
    valid: false, kind, karat: 18, error,
    assumptions: CALC_ASSUMPTIONS[kind] || Object.freeze([]),
  };
  for (const field of fields) out[field] = NaN;
  return out;
}

/** طلای ساخته‌شده (نو) ۱۸ عیار؛ نسخهٔ دارای اعتبارسنجی و فرضیات از خرید صرافی */
function madeGold({ weight, geram18, ojratPct = 0, soodPct = 0, taxPct = 0 } = {}) {
  const fields = ['weight', 'weightGram', 'perGram', 'base', 'ojrat', 'sood', 'tax', 'total', 'perGramTotal'];
  if (!isCalcNumber(weight) || !isCalcNumber(geram18, Number.MIN_VALUE) ||
      !isCalcPct(ojratPct) || !isCalcPct(soodPct) || !isCalcPct(taxPct)) {
    return invalidCalc('made', fields, 'وزن، نرخ گرم ۱۸ یا درصدهای خرید نامعتبر است.');
  }
  const b = buyGold({ weight, geram18, ojratPct, soodPct, taxPct });
  return {
    valid: true, kind: 'made', karat: 18, weight, weightGram: weight,
    perGram: geram18, ...b,
    assumptions: CALC_ASSUMPTIONS.made,
  };
}

/** طلای دست دوم ۱۸ عیار: ارزش پایه منهای کسری توافقی؛ بدون اجرت/سود/مالیات */
function usedGold({ weight, geram18, discountPct = 0 } = {}) {
  const fields = ['weight', 'base', 'discount', 'total', 'perGram', 'perGramTotal'];
  if (!isCalcNumber(weight) || !isCalcNumber(geram18, Number.MIN_VALUE) || !isCalcPct(discountPct)) {
    return invalidCalc('used', fields, 'وزن، نرخ گرم ۱۸ یا درصد کسری نامعتبر است.');
  }
  const base = weight * geram18;
  const discount = base * (discountPct / 100);
  const total = base - discount;
  const perGram = weight > 0 ? total / weight : 0;
  return {
    valid: true, kind: 'used', karat: 18, weight, perGram: geram18,
    base, discount, total, perGramTotal: perGram,
    assumptions: CALC_ASSUMPTIONS.used,
  };
}

/** طلای آب‌شده ۱۸ عیار: ارزش پایه منهای کسری آب‌شدن/عیارسنجی؛ بدون اجرت/سود/مالیات */
function meltedGold({ weight, geram18, feePct = 0 } = {}) {
  const fields = ['weight', 'value', 'fee', 'net', 'perGram', 'perGramTotal'];
  if (!isCalcNumber(weight) || !isCalcNumber(geram18, Number.MIN_VALUE) || !isCalcPct(feePct)) {
    return invalidCalc('melted', fields, 'وزن، نرخ گرم ۱۸ یا درصد کسری نامعتبر است.');
  }
  const value = weight * geram18;
  const fee = value * (feePct / 100);
  const net = value - fee;
  const perGram = weight > 0 ? net / weight : 0;
  return {
    valid: true, kind: 'melted', karat: 18, weight, perGram: geram18,
    value, fee, net, perGramTotal: perGram,
    assumptions: CALC_ASSUMPTIONS.melted,
  };
}

/** تعویض طلای ۱۸ عیار: اعتبار طلای قدیم در برابر هزینه کامل طلای جدید */
function exchangeGold({ oldWeight, newWeight, geram18, ojratPct = 0, soodPct = 0, taxPct = 0, oldFeePct = 0 } = {}) {
  const fields = ['oldWeight', 'newWeight', 'oldValue', 'oldFee', 'oldCredit',
    'newBase', 'newOjrat', 'newSood', 'newTax', 'newTotal', 'newPerGramTotal',
    'difference', 'payable', 'refundable'];
  if (!isCalcNumber(oldWeight) || !isCalcNumber(newWeight) || !isCalcNumber(geram18, Number.MIN_VALUE) ||
      !isCalcPct(ojratPct) || !isCalcPct(soodPct) || !isCalcPct(taxPct) || !isCalcPct(oldFeePct)) {
    return invalidCalc('exchange', fields, 'وزن‌ها، نرخ گرم ۱۸ یا درصدها نامعتبر است.');
  }
  const oldValue = oldWeight * geram18;
  const oldFee = oldValue * (oldFeePct / 100);
  const oldCredit = oldValue - oldFee;
  const nb = buyGold({ weight: newWeight, geram18, ojratPct, soodPct, taxPct });
  const difference = nb.total - oldCredit;
  return {
    valid: true, kind: 'exchange', karat: 18,
    oldWeight, newWeight, oldFeePct,
    oldValue, oldFee, oldCredit,
    newBase: nb.base, newOjrat: nb.ojrat, newSood: nb.sood, newTax: nb.tax,
    newTotal: nb.total, newPerGramTotal: nb.perGramTotal,
    difference, payable: Math.max(difference, 0), refundable: Math.max(-difference, 0),
    assumptions: CALC_ASSUMPTIONS.exchange,
  };
}

/** قیمت سربه‌سر گرم ۱۸ برای طلای ساخته‌شده با فرض فروش و کسر کارمزد */
function goldBreakEven({ geram18, ojratPct = 0, soodPct = 0, taxPct = 0, sellFeePct = 0 } = {}) {
  const fields = ['buyPerGramTotal', 'currentSellNetPerGram', 'breakEvenGeram18', 'difference', 'differencePct'];
  if (!isCalcNumber(geram18, Number.MIN_VALUE) ||
      !isCalcPct(ojratPct) || !isCalcPct(soodPct) || !isCalcPct(taxPct) ||
      !isCalcNumber(sellFeePct, 0, 100) || sellFeePct >= 100) {
    return invalidCalc('goldBreakEven', fields, 'نرخ گرم ۱۸، درصدها یا کارمزد فروش نامعتبر است.');
  }
  const buy = madeGold({ weight: 1, geram18, ojratPct, soodPct, taxPct });
  const keepRatio = 1 - sellFeePct / 100;
  const currentSellNetPerGram = geram18 * keepRatio;
  const breakEvenGeram18 = buy.perGramTotal / keepRatio;
  const difference = breakEvenGeram18 - geram18;
  return {
    valid: true, kind: 'goldBreakEven', karat: 18, geram18, sellFeePct,
    buyPerGramTotal: buy.perGramTotal,
    currentSellNetPerGram,
    breakEvenGeram18,
    difference,
    differencePct: (difference / geram18) * 100,
    assumptions: CALC_ASSUMPTIONS.goldBreakEven,
  };
}

/** ارزش نظری سکه ۱۸ عیار (یا پارسیان) بر پایه وزن، خلوص و نرخ گرم ۱۸ */
function coinTheoretical({ coinKey, geram18, count = 1, at, versions, coeff } = {}) {
  const fields = ['weight', 'purity', 'weight18Each', 'intrinsicEach', 'intrinsic'];
  const c = resolveCoefficients({ at, versions, coeff });
  const coin = typeof coinKey === 'string' ? (c.COINS[coinKey] || c.PARSIAN[coinKey]) : null;
  if (!coin || !isCalcNumber(geram18, Number.MIN_VALUE) || !Number.isInteger(count) || count < 1) {
    return invalidCalc('coinTheoretical', fields, 'نوع سکه، تعداد یا نرخ گرم ۱۸ نامعتبر است.');
  }
  const purity18 = c.CONST.KARAT / 24;
  const weight18Each = coin.weight * (coin.purity / purity18);
  const intrinsicEach = weight18Each * geram18;
  return {
    valid: true, kind: 'coinTheoretical', karat: 18, coinKey, count,
    title: coin.title, weight: coin.weight, purity: coin.purity,
    weight18Each, intrinsicEach, intrinsic: intrinsicEach * count,
    assumptions: CALC_ASSUMPTIONS.coinTheoretical,
  };
}

/** حباب سکه: اختلاف قیمت بازار و ارزش نظری (فقط موتور؛ در رابط نمایش داده نمی‌شود) */
function coinBubble({ price, coinKey, geram18, count = 1, at, versions, coeff } = {}) {
  const fields = ['price', 'intrinsicEach', 'intrinsic', 'bubbleEach', 'bubblePct', 'bubbleTotal', 'marketTotal'];
  const t = coinTheoretical({ coinKey, geram18, count, at, versions, coeff });
  if (!t.valid || !isCalcNumber(price)) {
    return invalidCalc('coinBubble', fields,
      !t.valid ? t.error : 'قیمت بازار یا تعداد سکه نامعتبر است.');
  }
  const bubbleEach = price - t.intrinsicEach;
  const bubblePct = (bubbleEach / t.intrinsicEach) * 100;
  return {
    valid: true, kind: 'coinBubble', karat: 18, coinKey, count,
    title: t.title, price, intrinsicEach: t.intrinsicEach, intrinsic: t.intrinsic,
    bubbleEach, bubblePct, bubbleTotal: bubbleEach * count, marketTotal: price * count,
    assumptions: CALC_ASSUMPTIONS.coinBubble,
  };
}

/** قیمت سربه‌سر گرم ۱۸ برای سکه با کسر کارمزد فروش و صفرشدن حباب */
function coinBreakEven({ price, coinKey, geram18, feePct = 0, count = 1, at, versions, coeff } = {}) {
  const fields = ['price', 'feePct', 'totalCost', 'breakEvenMarketEach', 'breakEvenGeram18',
    'currentIntrinsicEach', 'currentIntrinsic', 'requiredGoldChangePct'];
  const t = coinTheoretical({ coinKey, geram18, count, at, versions, coeff });
  if (!t.valid || !isCalcNumber(price) || !isCalcNumber(feePct, 0, 100) || feePct >= 100) {
    return invalidCalc('coinBreakEven', fields,
      !t.valid ? t.error : 'قیمت سکه یا کارمزد فروش نامعتبر است.');
  }
  const keepRatio = 1 - feePct / 100;
  const breakEvenMarketEach = price / keepRatio;
  const breakEvenGeram18 = breakEvenMarketEach / t.weight18Each;
  return {
    valid: true, kind: 'coinBreakEven', karat: 18, coinKey, count,
    title: t.title, price, feePct,
    totalCost: price * count,
    breakEvenMarketEach, breakEvenGeram18,
    currentIntrinsicEach: t.intrinsicEach, currentIntrinsic: t.intrinsic,
    requiredGoldChangePct: ((breakEvenGeram18 / geram18) - 1) * 100,
    assumptions: CALC_ASSUMPTIONS.coinBreakEven,
  };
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
  MONEY, ROUNDING, CONST, COINS, PARSIAN, PERSIAN_SOTS, COEFFICIENT_VERSIONS, CALC_ASSUMPTIONS,
  coefficientsAt, rialToToman, tomanToRial, convertMoney, roundTo, roundMoneyDisplay, roundWeight,
  karatToPurity, purityToKarat, priceForKarat,
  ratesFromMazaneh, ratesFromGeram18, buyGold, gramsForBudget, sellGold, parsianPrice, coinDeal, convertUnits,
  madeGold, usedGold, meltedGold, exchangeGold, goldBreakEven, coinTheoretical, coinBubble, coinBreakEven,
};
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (typeof window !== 'undefined') window.GoldEngine = API;
