/* تست فاز ۶: ماشین‌حساب‌های تکمیلی ۱۸ عیار، فرضیات، ورودی نامعتبر و قرارداد رابط */
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const E = require('./engine.js');
const ROOT = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(resolve(ROOT, p), 'utf8').replace(/^\uFEFF/, '');

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}
function close(got, want, eps = 1e-7) {
  return Number.isFinite(got) && Math.abs(got - want) <= Math.max(eps, Math.abs(want) * 1e-12);
}
function eqClose(name, got, want, eps = 1e-7) {
  check(name, close(got, want, eps), `got=${got} want=${want}`);
}

// نمونه‌های مستقل بدون استفاده از توابع موتور
const G = 24846000;
const W = 7.253;
const O = 7, S = 7, T = 9;
function refMade(w, g, o, s, t) {
  const base = w * g;
  const ojrat = base * o / 100;
  const sood = (base + ojrat) * s / 100;
  const tax = (ojrat + sood) * t / 100;
  const total = base + ojrat + sood + tax;
  return { base, ojrat, sood, tax, total, perGramTotal: w > 0 ? total / w : 0 };
}
function refCoinIntrinsic(weight, purity, g) {
  const weight18Each = weight * (purity / 0.75);
  return { weight18Each, intrinsicEach: weight18Each * g };
}

// ۱) طلای ساخته‌شده
const made = E.madeGold({ weight: W, geram18: G, ojratPct: O, soodPct: S, taxPct: T });
const rm = refMade(W, G, O, S, T);
check('made gold valid', made.valid === true && made.kind === 'made' && made.karat === 18);
for (const k of ['base', 'ojrat', 'sood', 'tax', 'total', 'perGramTotal']) eqClose('independent made ' + k, made[k], rm[k]);
check('made gold exposes assumptions', Array.isArray(made.assumptions) && made.assumptions.length > 0);
const madeZero = E.madeGold({ weight: 0, geram18: G, ojratPct: O, soodPct: S, taxPct: T });
check('made gold zero weight returns zero', madeZero.valid && madeZero.total === 0 && madeZero.perGramTotal === 0);

// ۲) طلای دست دوم
const dPct = 12.5;
const used = E.usedGold({ weight: W, geram18: G, discountPct: dPct });
const refUsedBase = W * G, refUsedDiscount = refUsedBase * dPct / 100, refUsedTotal = refUsedBase - refUsedDiscount;
eqClose('independent used base', used.base, refUsedBase);
eqClose('independent used discount', used.discount, refUsedDiscount);
eqClose('independent used total', used.total, refUsedTotal);
eqClose('independent used per gram', used.perGramTotal, refUsedTotal / W);
check('used gold valid and assumptions', used.valid && used.kind === 'used' && used.assumptions.length > 0);
const usedFull = E.usedGold({ weight: 2, geram18: G, discountPct: 100 });
check('used gold 100 percent discount is zero', usedFull.valid && usedFull.total === 0 && usedFull.perGramTotal === 0);
const usedZero = E.usedGold({ weight: 0, geram18: G, discountPct: 10 });
check('used gold zero weight safe', usedZero.valid && usedZero.total === 0 && usedZero.perGramTotal === 0);

// ۳) طلای آب‌شده
const feePct = 2.25;
const melted = E.meltedGold({ weight: W, geram18: G, feePct });
const refMeltValue = W * G, refMeltFee = refMeltValue * feePct / 100, refMeltNet = refMeltValue - refMeltFee;
eqClose('independent melted value', melted.value, refMeltValue);
eqClose('independent melted fee', melted.fee, refMeltFee);
eqClose('independent melted net', melted.net, refMeltNet);
eqClose('independent melted per gram', melted.perGramTotal, refMeltNet / W);
check('melted gold valid and assumptions', melted.valid && melted.kind === 'melted' && melted.assumptions.length > 0);
check('melted gold 100 percent fee is zero', E.meltedGold({ weight: 3, geram18: G, feePct: 100 }).net === 0);

// ۴) تعویض — حالت پرداختی مشتری
const oldW = 5.5, newW = 8.25, oldFee = 2, newPct = refMade(newW, G, O, S, T);
const exPay = E.exchangeGold({ oldWeight: oldW, newWeight: newW, geram18: G, ojratPct: O, soodPct: S, taxPct: T, oldFeePct: oldFee });
const refOldValue = oldW * G, refOldFee = refOldValue * oldFee / 100, refOldCredit = refOldValue - refOldFee;
const refDiffPay = newPct.total - refOldCredit;
eqClose('exchange old value', exPay.oldValue, refOldValue);
eqClose('exchange old fee', exPay.oldFee, refOldFee);
eqClose('exchange old credit', exPay.oldCredit, refOldCredit);
eqClose('exchange new base', exPay.newBase, newPct.base);
eqClose('exchange new ojrat', exPay.newOjrat, newPct.ojrat);
eqClose('exchange new sood', exPay.newSood, newPct.sood);
eqClose('exchange new tax', exPay.newTax, newPct.tax);
eqClose('exchange new total', exPay.newTotal, newPct.total);
eqClose('exchange positive difference', exPay.difference, refDiffPay);
check('exchange payable/refundable split', close(exPay.payable, refDiffPay) && exPay.refundable === 0 && exPay.valid === true);
check('exchange assumptions present', exPay.assumptions.length >= 2);

// تعویض — حالت برگشتی به مشتری
const exRefund = E.exchangeGold({ oldWeight: 12, newWeight: 3, geram18: G, ojratPct: O, soodPct: S, taxPct: T, oldFeePct: 0 });
const refRefundDiff = refMade(3, G, O, S, T).total - 12 * G;
check('exchange refundable when old credit exceeds new cost',
  exRefund.valid && exRefund.difference < 0 && close(exRefund.refundable, -refRefundDiff) && exRefund.payable === 0,
  `diff=${exRefund.difference} refund=${exRefund.refundable}`);
const exZero = E.exchangeGold({ oldWeight: 0, newWeight: 0, geram18: G, ojratPct: O, soodPct: S, taxPct: T, oldFeePct: 0 });
check('exchange zero weights gives zero difference', exZero.valid && exZero.oldCredit === 0 && exZero.newTotal === 0 && exZero.difference === 0);

// ۵) ارزش نظری سکه
const emami = refCoinIntrinsic(8.133, 0.9, G);
const theoEmami = E.coinTheoretical({ coinKey: 'emami', geram18: G, count: 3 });
eqClose('independent emami weight18 each', theoEmami.weight18Each, emami.weight18Each);
eqClose('independent emami intrinsic each', theoEmami.intrinsicEach, emami.intrinsicEach);
eqClose('independent emami intrinsic total', theoEmami.intrinsic, emami.intrinsicEach * 3);
check('coin theoretical valid/kind/count/assumptions', theoEmami.valid && theoEmami.kind === 'coinTheoretical' && theoEmami.count === 3 && theoEmami.assumptions.length > 0);
const theoParsian = E.coinTheoretical({ coinKey: 'p500', geram18: G, count: 2 });
eqClose('independent parsian 500 intrinsic each', theoParsian.intrinsicEach, G / 2);
eqClose('independent parsian 500 intrinsic total', theoParsian.intrinsic, G);
check('coin theoretical supports parsian coins', theoParsian.valid && theoParsian.coinKey === 'p500');

// سازگاری تاریخی ضرایب در ارزش نظری
const cv1 = {
  id: 'test-v1', effectiveFrom: Date.UTC(2020, 0, 1),
  CONST: { MESGHAL_GRAMS: 4.6083, MAZANEH_KARAT: 17, KARAT: 18, OUNCE_GRAMS: 31.1035 },
  COINS: { emami: { title: 'تست', weight: 8, purity: 0.9 } }, PARSIAN: {},
};
const cv2 = { ...cv1, id: 'test-v2', effectiveFrom: Date.UTC(2026, 0, 1), COINS: { emami: { title: 'تست', weight: 10, purity: 0.9 } } };
const histTheo = E.coinTheoretical({ coinKey: 'emami', geram18: 1000, count: 1, coeff: cv1 });
const newTheo = E.coinTheoretical({ coinKey: 'emami', geram18: 1000, count: 1, at: Date.UTC(2027, 0, 1), versions: [cv1, cv2] });
eqClose('historical coin theoretical uses snapshot coefficient', histTheo.intrinsicEach, 8 * 1.2 * 1000);
eqClose('new coin theoretical uses new coefficient', newTheo.intrinsicEach, 10 * 1.2 * 1000);

// ۶) حباب سکه
const priceEmami = 253000000;
const bubble = E.coinBubble({ price: priceEmami, coinKey: 'emami', geram18: G, count: 2 });
const refBubbleEach = priceEmami - emami.intrinsicEach;
const refBubblePct = refBubbleEach / emami.intrinsicEach * 100;
eqClose('independent bubble each', bubble.bubbleEach, refBubbleEach);
eqClose('independent bubble pct', bubble.bubblePct, refBubblePct);
eqClose('independent bubble total', bubble.bubbleTotal, refBubbleEach * 2);
eqClose('independent bubble market total', bubble.marketTotal, priceEmami * 2);
check('coin bubble valid/assumptions', bubble.valid && bubble.kind === 'coinBubble' && bubble.assumptions.length > 0);
const negativeBubble = E.coinBubble({ price: 1, coinKey: 'emami', geram18: G, count: 1 });
check('coin bubble can be negative when market price is below intrinsic', negativeBubble.valid && negativeBubble.bubbleEach < 0 && negativeBubble.bubblePct < 0);

// ۷) سربه‌سر سکه
const feeCoin = 1;
const beCoin = E.coinBreakEven({ price: priceEmami, coinKey: 'emami', geram18: G, feePct: feeCoin, count: 2 });
const refBeMarket = priceEmami / (1 - feeCoin / 100);
const refBeGeram = refBeMarket / emami.weight18Each;
eqClose('independent coin break-even market each', beCoin.breakEvenMarketEach, refBeMarket);
eqClose('independent coin break-even gram18', beCoin.breakEvenGeram18, refBeGeram);
eqClose('independent coin break-even current intrinsic', beCoin.currentIntrinsicEach, emami.intrinsicEach);
eqClose('independent coin break-even required change pct', beCoin.requiredGoldChangePct, (refBeGeram / G - 1) * 100);
eqClose('independent coin break-even total cost', beCoin.totalCost, priceEmami * 2);
check('coin break-even valid/assumptions', beCoin.valid && beCoin.kind === 'coinBreakEven' && beCoin.assumptions.length > 0);

// ۸) سربه‌سر طلای ساخته‌شده
const sellFee = 1.5;
const beGold = E.goldBreakEven({ geram18: G, ojratPct: O, soodPct: S, taxPct: T, sellFeePct: sellFee });
const refPerGramTotal = rm.perGramTotal;
const refBeGoldGeram = refPerGramTotal / (1 - sellFee / 100);
eqClose('independent gold break-even buy per gram', beGold.buyPerGramTotal, refPerGramTotal);
eqClose('independent gold break-even gram18', beGold.breakEvenGeram18, refBeGoldGeram);
eqClose('independent gold break-even difference', beGold.difference, refBeGoldGeram - G);
eqClose('independent gold break-even current sell net', beGold.currentSellNetPerGram, G * (1 - sellFee / 100));
check('gold break-even valid/assumptions', beGold.valid && beGold.kind === 'goldBreakEven' && beGold.assumptions.length > 0);

// ۹) ورودی‌های نامعتبر: valid=false، error و NaN
function invalid(name, res, field) {
  check('invalid rejected: ' + name, res && res.valid === false && typeof res.error === 'string' && res.error.length > 0 &&
    Number.isNaN(res[field]) && Array.isArray(res.assumptions) && res.assumptions.length > 0, JSON.stringify(res));
}
invalid('made negative weight', E.madeGold({ weight: -1, geram18: G, ojratPct: O, soodPct: S, taxPct: T }), 'total');
invalid('made zero rate', E.madeGold({ weight: 1, geram18: 0, ojratPct: O, soodPct: S, taxPct: T }), 'total');
invalid('made tax over 100', E.madeGold({ weight: 1, geram18: G, ojratPct: O, soodPct: S, taxPct: 101 }), 'total');
invalid('made NaN input', E.madeGold({ weight: NaN, geram18: G, ojratPct: O, soodPct: S, taxPct: T }), 'base');
invalid('used discount over 100', E.usedGold({ weight: 1, geram18: G, discountPct: 101 }), 'total');
invalid('used negative weight', E.usedGold({ weight: -0.1, geram18: G, discountPct: 1 }), 'base');
invalid('melted fee over 100', E.meltedGold({ weight: 1, geram18: G, feePct: 120 }), 'net');
invalid('melted zero rate', E.meltedGold({ weight: 1, geram18: 0, feePct: 1 }), 'value');
invalid('exchange old weight negative', E.exchangeGold({ oldWeight: -1, newWeight: 1, geram18: G, ojratPct: O, soodPct: S, taxPct: T, oldFeePct: 0 }), 'difference');
invalid('exchange old fee over 100', E.exchangeGold({ oldWeight: 1, newWeight: 1, geram18: G, ojratPct: O, soodPct: S, taxPct: T, oldFeePct: 150 }), 'oldCredit');
invalid('exchange new weight NaN', E.exchangeGold({ oldWeight: 1, newWeight: NaN, geram18: G, ojratPct: O, soodPct: S, taxPct: T, oldFeePct: 0 }), 'newTotal');
invalid('coin theoretical unknown coin', E.coinTheoretical({ coinKey: 'nope', geram18: G, count: 1 }), 'intrinsicEach');
invalid('coin theoretical zero count', E.coinTheoretical({ coinKey: 'emami', geram18: G, count: 0 }), 'intrinsic');
invalid('coin theoretical fractional count', E.coinTheoretical({ coinKey: 'emami', geram18: G, count: 1.5 }), 'intrinsicEach');
invalid('coin theoretical zero rate', E.coinTheoretical({ coinKey: 'emami', geram18: 0, count: 1 }), 'intrinsicEach');
invalid('coin bubble negative price', E.coinBubble({ price: -1, coinKey: 'emami', geram18: G, count: 1 }), 'bubbleEach');
invalid('coin bubble unknown coin', E.coinBubble({ price: 100, coinKey: 'nope', geram18: G, count: 1 }), 'intrinsicEach');
invalid('coin break-even fee 100', E.coinBreakEven({ price: 100, coinKey: 'emami', geram18: G, feePct: 100, count: 1 }), 'breakEvenGeram18');
invalid('coin break-even negative price', E.coinBreakEven({ price: -1, coinKey: 'emami', geram18: G, feePct: 0, count: 1 }), 'breakEvenGeram18');
invalid('gold break-even fee 100', E.goldBreakEven({ geram18: G, ojratPct: O, soodPct: S, taxPct: T, sellFeePct: 100 }), 'breakEvenGeram18');
invalid('gold break-even zero rate', E.goldBreakEven({ geram18: 0, ojratPct: O, soodPct: S, taxPct: T, sellFeePct: 1 }), 'breakEvenGeram18');

// ۱۰) سازگاری با توابع قبلی و خروجی موتور
check('legacy buyGold result has no new wrapper requirement', (() => {
  const b = E.buyGold({ weight: W, geram18: G, ojratPct: O, soodPct: S, taxPct: T });
  return close(b.total, rm.total) && !('valid' in b);
})());
check('legacy coinDeal still has no bubble fields', (() => {
  const d = E.coinDeal({ price: priceEmami, count: 1, coinKey: 'emami', geram18: G });
  return !('bubbleEach' in d) && !('bubblePct' in d);
})());
check('engine exports all phase 6 calculators and assumptions', [
  'madeGold', 'usedGold', 'meltedGold', 'exchangeGold', 'goldBreakEven',
  'coinTheoretical', 'coinBubble', 'coinBreakEven', 'CALC_ASSUMPTIONS',
].every(k => k in E));
check('assumptions frozen and contain all calculator keys',
  Object.isFrozen(E.CALC_ASSUMPTIONS) && ['made', 'used', 'melted', 'exchange', 'coinTheoretical', 'coinBubble', 'coinBreakEven', 'goldBreakEven']
    .every(k => Array.isArray(E.CALC_ASSUMPTIONS[k]) && E.CALC_ASSUMPTIONS[k].length > 0 &&
      Object.isFrozen(E.CALC_ASSUMPTIONS[k])));

// ۱۱) قرارداد رابط کاربری و مستندات
const index = read('index.html');
const renderJs = read('render.js');
const coinJs = read('coin.js');
const trialHtml = read('trial.html');
for (const id of ['u-weight', 'u-discount', 'used-result', 'x-old-weight', 'x-new-weight', 'x-old-fee', 'exchange-result', 'm-weight', 'm-fee', 'melted-result']) {
  check('index has phase 6 input/result: ' + id, index.includes('id="' + id + '"') && trialHtml.includes('id="' + id + '"'));
}
check('index uses short reset label', index.includes('id="resetBtn">مقادیر پیش‌فرض</button>') &&
  !index.includes('بازگرداندن به مقادیر پیش‌فرض') && trialHtml.includes('id="resetBtn">مقادیر پیش‌فرض</button>'));
check('render.js wires all phase 6 calculators through engine', ['E.madeGold', 'E.usedGold', 'E.meltedGold', 'E.exchangeGold']
  .every(fn => renderJs.includes(fn)) && renderJs.includes('renderUsed') && renderJs.includes('renderExchange') && renderJs.includes('renderMelted'));
check('coin.js shows theoretical value and break-even but no bubble field', coinJs.includes('E.coinTheoretical') &&
  coinJs.includes('E.coinBreakEven') && !coinJs.includes('coinBubble') && !coinJs.includes('bubble') &&
  /import\s*\{[^}]*\bfmt2\b[^}]*\}\s*from '\.\/format\.js'/.test(coinJs));
check('phase 6 coin UI files do not mention bubble display', !renderJs.includes('حباب') && !coinJs.includes('حباب') && !renderJs.includes('coinBubble') && !coinJs.includes('coinBubble'));
check('app.js listens for phase 6 inputs', ['u-weight', 'x-old-weight', 'm-weight', 'm-fee'].every(id => read('app.js').includes("'" + id + "'")) &&
  read('app.js').includes('renderUsed') && read('app.js').includes('renderExchange') && read('app.js').includes('renderMelted'));
check('settings apply defaults initializes phase 6 fields', read('settings.js').includes("'m-fee'") && read('settings.js').includes("'u-discount'") && read('settings.js').includes("'x-old-fee'"));
check('phase 6 spec exists', existsSync(resolve(ROOT, 'docs/specs/phase-06.md')));
check('CI runs phase6 tests', read('.github/workflows/test.yml').includes('phase6.test.mjs') && read('repo.test.mjs').includes('phase6.test.mjs'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
