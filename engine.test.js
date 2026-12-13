/* تست واحد موتور محاسبه — اجرا با Node */
const E = require('./engine.js');

let pass = 0, fail = 0;
function eq(name, got, want, tol) {
  tol = tol != null ? tol : 1;
  const cond = Math.abs(got - want) <= tol;
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + ' | got=' + got.toFixed(0) + ' want=' + want.toFixed(0));
}
function check(name, cond) {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name);
}

// مظنه ۱۱۴٬۰۹۸٬۰۰۰ تومان (نمونه واقعی بازار)
const r = E.ratesFromMazaneh(114098000);
eq('گرم ۱۸ از مظنه', r.geram18, 26219000, 50000);
eq('گرم ۲۴ از گرم ۱۸', r.geram24, r.geram18 / 0.75, 1);

// خرید ۵ گرم طلای ۱۸: اجرت ۷٪، سود ۷٪، مالیات ۹٪
const b = E.buyGold({ weight: 5, karat: 18, geram24: r.geram24, ojratPct: 7, soodPct: 7, taxPct: 9 });
eq('ارزش ذاتی ۵ گرم', b.base, 5 * r.geram18, 1);
eq('اجرت ۷٪', b.ojrat, 5 * r.geram18 * 0.07, 1);
const sood = (5 * r.geram18 * 1.07) * 0.07;
eq('سود ۷٪ روی (طلا+اجرت)', b.sood, sood, 1);
eq('مالیات ۹٪ روی (اجرت+سود)', b.tax, (5 * r.geram18 * 0.07 + sood) * 0.09, 1);
eq('جمع کل', b.total, 5 * r.geram18 + 5 * r.geram18 * 0.07 + sood + (5 * r.geram18 * 0.07 + sood) * 0.09, 1);

// حالت معکوس: با ۲۶۲٬۱۹۰٬۰۰۰ چند گرم ۱۸ بدون اضافات؟ = ۱۰ گرم
const factor = 1 + 0.07 + 1.07 * 0.07 + (0.07 + 1.07 * 0.07) * 0.09;
const inv = E.gramsForBudget({ budget: 10 * r.geram18 * factor, karat: 18, geram24: r.geram24, ojratPct: 7, soodPct: 7, taxPct: 9 });
eq('معکوس: ۱۰ گرم با اضافات', inv.grams, 10, 0.01);

// نمونه واقعی تصویر: بودجه ۵۰۰ میلیون، گرم ۱۸ برابر ۲۵٬۷۷۵٬۰۰۰ و اجرت/سود ۷٪ و مالیات ۹٪
const sr = E.ratesFromGeram18(25775000);
const sg = E.gramsForBudget({ budget: 500000000, karat: 18, geram24: sr.geram24, ojratPct: 7, soodPct: 7, taxPct: 9 });
eq('بودجه: هر گرم تمام‌شده', sg.perGramTotal, 29845929, 1);
eq('بودجه: وزن دقیق', sg.grams, 16.752703, 0.000001);
const sb = E.buyGold({ weight: sg.grams, karat: 18, geram24: sr.geram24, ojratPct: 7, soodPct: 7, taxPct: 9 });
eq('بودجه: بازگشت وزن به همان مبلغ', sb.total, 500000000, 1);

// فروش ۱۰ گرم طلای ۱۸ آب‌شده با اجرت صرافی ۱٪
const s = E.sellGold({ weight: 10, karat: 18, geram24: r.geram24, feePct: 1 });
eq('ارزش آب‌شده ۱۰ گرم ۱۸', s.value, 10 * (18 / 24) * r.geram24, 1);
eq('خالص دست فروشنده', s.net, 10 * (18 / 24) * r.geram24 * 0.99, 1);

// سکه پارسیان ۵۰۰ سوت = نیم گرم ۱۸
eq('پارسیان ۵۰۰ سوت', E.parsianPrice(r.geram18, 500), r.geram18 / 2, 1);

// سکه امامی: قیمت ۲۶۳٬۳۲۰٬۰۰۰ — ارزش طلا و مبلغ کل، بدون عدد حباب
const c = E.coinDeal({ price: 263320000, count: 1, coinKey: 'emami', geram24: r.geram24 });
eq('ارزش طلای امامی', c.intrinsicEach, 8.133 * 0.9 * r.geram24, 100);
eq('مبلغ کل امامی', c.total, 263320000, 1);
check('خروجی سکه بدون عدد حباب', !('bubbleEach' in c) && !('bubblePct' in c));

// سکه پارسیان ۵۰۰ سوت با قیمت ذاتی: خلوص ۰٫۷۵ و وزن ۰٫۵ گرم
const pc = E.coinDeal({ price: r.geram18 / 2, count: 1, coinKey: 'p500', geram24: r.geram24 });
eq('ارزش طلای پارسیان ۵۰۰', pc.intrinsicEach, r.geram18 / 2, 1);

// تبدیل واحد: ۱ مثقال = ۴٫۶۰۸۳ گرم = ۴۶۰۸٫۳ سوت
eq('مثقال به گرم', E.convertUnits({ value: 1, from: 'mesghal', to: 'gram' }), 4.6083, 0.0001);
eq('گرم به سوت', E.convertUnits({ value: 2, from: 'gram', to: 'sot' }), 2000, 0.01);

// نرخ از گرم ۱۸ فید: گرم ۲۴ = ۱۸ ÷ ۰٫۷۵، و مظنه معکوس همان فرمول است
const fr = E.ratesFromGeram18(26339200);
eq('فید: گرم ۲۴', fr.geram24, 26339200 / 0.75, 0.01);
eq('فید: مظنه برگشتی', E.ratesFromMazaneh(fr.mazaneh).geram18, 26339200, 0.01);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
