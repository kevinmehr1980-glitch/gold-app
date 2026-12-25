/* تست مستقل مالی/واحد پول/گرد کردن/ضرایب تاریخ‌دار — اجرا با Node */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const E = require('./engine.js');
const code = readFileSync(new URL('./format-core.js', import.meta.url), 'utf8');
const F = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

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

// مرجع مستقل (بدون استفاده از توابع موتور)
function refBuy(w, g, o, s, t) {
  const base = w * g;
  const ojrat = base * o / 100;
  const sood = (base + ojrat) * s / 100;
  const tax = (ojrat + sood) * t / 100;
  const total = base + ojrat + sood + tax;
  return { base, ojrat, sood, tax, total, perGramTotal: w > 0 ? total / w : 0 };
}
function refBudget(budget, g, o, s, t) {
  const fo = o / 100, fs = s / 100, ft = t / 100;
  const factor = 1 + fo + (1 + fo) * fs + (fo + (1 + fo) * fs) * ft;
  const perGramTotal = g * factor;
  return { grams: budget / perGramTotal, perGramTotal };
}
function refSell(w, g, fee) {
  const value = w * g;
  const cut = value * fee / 100;
  return { value, fee: cut, net: value - cut, netPerGram: (value - cut) / w };
}

// ۱) نمونه مستقل خرید
const G = 24846000;
const BW = 7.253;
const b = E.buyGold({ weight: BW, geram18: G, ojratPct: 7, soodPct: 7, taxPct: 9 });
const rb = refBuy(BW, G, 7, 7, 9);
for (const k of ['base', 'ojrat', 'sood', 'tax', 'total', 'perGramTotal']) eqClose('independent buy ' + k, b[k], rb[k]);

// ۲) نمونه مستقل بودجه و معکوس
const bud = refBudget(500000000, G, 7, 7, 9);
const gb = E.gramsForBudget({ budget: 500000000, geram18: G, ojratPct: 7, soodPct: 7, taxPct: 9 });
eqClose('independent budget perGramTotal', gb.perGramTotal, bud.perGramTotal);
eqClose('independent budget grams', gb.grams, bud.grams);
const back = E.buyGold({ weight: gb.grams, geram18: G, ojratPct: 7, soodPct: 7, taxPct: 9 });
eqClose('budget roundtrip total', back.total, 500000000, 1e-5);

// ۳) نمونه مستقل فروش
const sw = 12.345, sfee = 1.5;
const s = E.sellGold({ weight: sw, geram18: G, feePct: sfee });
const rs = refSell(sw, G, sfee);
for (const k of ['value', 'fee', 'net', 'netPerGram']) eqClose('independent sell ' + k, s[k], rs[k]);

// ۴) مرزها و صفرها
const zBuy = E.buyGold({ weight: 0, geram18: G, ojratPct: 7, soodPct: 7, taxPct: 9 });
check('zero weight buy returns zero totals', zBuy.base === 0 && zBuy.total === 0 && zBuy.perGramTotal === 0);
const zeroPct = E.buyGold({ weight: 2, geram18: G, ojratPct: 0, soodPct: 0, taxPct: 0 });
check('zero percentages total equals base', zeroPct.total === zeroPct.base && zeroPct.ojrat === 0 && zeroPct.tax === 0);
check('zero budget gives zero grams', E.gramsForBudget({ budget: 0, geram18: G, ojratPct: 7, soodPct: 7, taxPct: 9 }).grams === 0);
check('zero percentages budget is budget/rate',
  close(E.gramsForBudget({ budget: 24846000, geram18: G, ojratPct: 0, soodPct: 0, taxPct: 0 }).grams, 1));
const zSell = E.sellGold({ weight: 0, geram18: G, feePct: 1 });
check('zero weight sell returns zero', zSell.value === 0 && zSell.fee === 0 && zSell.net === 0 && zSell.netPerGram === 0);
const fullFee = E.sellGold({ weight: 3, geram18: G, feePct: 100 });
check('100 percent sell fee leaves zero net', fullFee.net === 0 && fullFee.netPerGram === 0);

// ۵) گرد کردن تعریف‌شده
check('rounding constants defined', E.ROUNDING.MONEY_DISPLAY_STEP === 1000 && E.ROUNDING.WEIGHT_DECIMALS === 4);
check('money display rounds boundaries', E.roundMoneyDisplay(499) === 0 && E.roundMoneyDisplay(500) === 1000 &&
  E.roundMoneyDisplay(1499) === 1000 && E.roundMoneyDisplay(1500) === 2000 &&
  E.roundMoneyDisplay(500088340) === 500088000);
check('roundTo rejects invalid step', Number.isNaN(E.roundTo(10, 0)) && Number.isNaN(E.roundTo(NaN, 1000)));
check('weight rounding 4 decimals', E.roundWeight(16.752703) === 16.7527 && E.roundWeight(0.123456) === 0.1235);

// ۶) ریال/تومان
check('money base is toman', E.MONEY.BASE === 'toman' && E.MONEY.RIAL_PER_TOMAN === 10);
check('rial to toman', E.rialToToman(2480000000) === 248000000);
check('toman to rial', E.tomanToRial(248000000) === 2480000000);
eqClose('convertMoney rial->toman', E.convertMoney({ amount: 123450, from: 'rial', to: 'toman' }), 12345);
eqClose('convertMoney toman->rial', E.convertMoney({ amount: 12345, from: 'toman', to: 'rial' }), 123450);
check('convertMoney invalid units return NaN',
  Number.isNaN(E.convertMoney({ amount: 10, from: 'usd', to: 'toman' })) &&
  Number.isNaN(E.convertMoney({ amount: NaN, from: 'toman', to: 'rial' })));

// ۷) ارقام فارسی/عربی و جداکننده‌ها
check('fa converts digits', F.fa('1402') === '۱۴۰۲');
check('unfa persian grouped integer', F.unfa('۱۲۳٬۴۵۶') === '123456');
check('unfa persian decimal', F.unfa('۱۲۳٫۴۵') === '123.45');
check('unfa arabic digits', F.unfa('١٢٣٬٤٥٦') === '123456');
check('unfa spaces and percent', F.unfa(' ۵۰٪ ') === '50');

// ۸) تبدیل عیار (فقط موتور؛ UI همچنان ۱۸ عیار)
check('karat to purity', E.karatToPurity(18) === 0.75 && E.karatToPurity(24) === 1);
check('purity to karat', E.purityToKarat(0.75) === 18 && E.purityToKarat(0.9) === 21.6);
check('karat price 18 keeps base', E.priceForKarat({ geram18: 24000000, karat: 18 }) === 24000000);
eqClose('karat price 24 from 18', E.priceForKarat({ geram18: 24000000, karat: 24 }), 32000000);
check('karat price invalid base returns NaN', Number.isNaN(E.priceForKarat({ geram18: 24000000, karat: 18, baseKarat: 0 })));

// ۹) مظنه و ضرایب تاریخ‌دار
eqClose('mazaneh default matches independent', E.ratesFromMazaneh(114098000).geram18, (114098000 / 4.6083) * (18 / 17));
check('coefficient versions are frozen', Object.isFrozen(E.COEFFICIENT_VERSIONS) && Object.isFrozen(E.COEFFICIENT_VERSIONS[0].CONST));
check('coefficientsAt picks earliest for old times',
  E.coefficientsAt(Date.UTC(2019, 0, 1)).id === E.COEFFICIENT_VERSIONS[0].id);
const v1 = {
  id: 'test-v1', effectiveFrom: Date.UTC(2020, 0, 1),
  CONST: { MESGHAL_GRAMS: 4.6083, MAZANEH_KARAT: 17, KARAT: 18, OUNCE_GRAMS: 31.1035 },
  COINS: { emami: { title: 'test', weight: 8.133, purity: 0.9 } }, PARSIAN: {},
};
const v2 = {
  id: 'test-v2', effectiveFrom: Date.UTC(2026, 0, 1),
  CONST: { ...v1.CONST, MESGHAL_GRAMS: 5 },
  COINS: v1.COINS, PARSIAN: {},
};
const versions = [v1, v2];
const hist = Date.UTC(2025, 5, 1), later = Date.UTC(2026, 6, 1);
eqClose('historical mazaneh uses historical coefficient',
  E.ratesFromMazaneh(100000000, { at: hist, versions }).geram18, (100000000 / 4.6083) * (18 / 17));
eqClose('new mazaneh uses new coefficient',
  E.ratesFromMazaneh(100000000, { at: later, versions }).geram18, (100000000 / 5) * (18 / 17));
eqClose('historical unit conversion unchanged after new version',
  E.convertUnits({ value: 1, from: 'mesghal', to: 'gram', at: hist, versions }), 4.6083);
eqClose('historical coin uses snapshot coefficient',
  E.coinDeal({ price: 100, count: 1, coinKey: 'emami', geram18: 1000, coeff: v1 }).intrinsicEach,
  8.133 * (0.9 / 0.75) * 1000);
check('coin result has no bubble fields',
  (() => { const c = E.coinDeal({ price: 1, count: 1, coinKey: 'emami', geram18: G }); return !('bubbleEach' in c) && !('bubblePct' in c); })());

// ۱۰) سکه و پارسیان مستقل
const emami = E.coinDeal({ price: 253000000, count: 2, coinKey: 'emami', geram18: G });
eqClose('emami intrinsic independent', emami.intrinsicEach, 8.133 * (0.9 / 0.75) * G);
eqClose('emami total', emami.total, 506000000);
eqClose('parsian price independent', E.parsianPrice(G, 500), G / 2);
check('parsian list retains 15 weights', E.PERSIAN_SOTS.length === 15 && !!E.PARSIAN.p500);
eqClose('convert units gram/sot independent', E.convertUnits({ value: 2, from: 'gram', to: 'sot' }), 2000);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
