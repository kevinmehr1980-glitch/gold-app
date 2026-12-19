/* نرخ‌های مشتق، هشدارهای نرخ و برچسب منبع */
import { state } from './config.js';
import { validTime } from './util.js';
import { fa, fmt2, sourceName, stampFa } from './format.js';

const E = window.GoldEngine;

// حالت خودکار: گرم ۱۸ از فید؛ نرخ آب‌شده از تنظیم دستی (فید آب‌شده ندارد)
export function useLive() { return state.S.auto && !!state.LIVE; }
export function rates() {
  const { S, LIVE } = state;
  const r = useLive() ? E.ratesFromGeram18(LIVE.geram18) : E.ratesFromMazaneh(S.mazaneh);
  // انتخاب صریح کاربر؛ حذف اجباری نرخ دستی برای تعطیلات و بازارهای بدون فید انجام نمی‌شود.
  r.abshode = S.abshodeMode === 'derived' ? r.geram24 : S.abshode;
  return r;
}
export function abshodeWarning(r) {
  if (state.S.abshodeMode !== 'manual' || !(r.geram24 > 0)) return '';
  const deviation = (r.abshode - r.geram24) / r.geram24 * 100;
  return Math.abs(deviation) > 10
    ? `هشدار: نرخ آب‌شده ${fa(fmt2(Math.abs(deviation)))}٪ ${deviation > 0 ? 'بیشتر' : 'کمتر'} از گرم ۲۴ محاسباتی است؛ صفر اضافه یا نرخ اشتباه را بررسی کنید.`
    : '';
}
// هر نرخ دستی با گرم ۲۴ مقایسه می‌شود تا صفر اضافه بی‌سروصدا وارد محاسبه نشود.
export function mazanehWarning(r) {
  if (useLive() || !(r.abshode > 0)) return '';
  const deviation = (r.geram18 - r.abshode * 0.75) / (r.abshode * 0.75) * 100;
  return Math.abs(deviation) > 40
    ? `هشدار: مظنه ${fa(fmt2(Math.abs(deviation)))}٪ ${deviation > 0 ? 'بالاتر' : 'پایین‌تر'} از مقداری است که نرخ آب‌شده نشان می‌دهد؛ صفر اضافه یا نرخ اشتباه را بررسی کنید.`
    : '';
}
export function coinPrice(key) {
  return useLive() && key === 'emami' && state.LIVE.coinEmami ? state.LIVE.coinEmami : state.S.coins[key];
}
// سکه‌های bonbast (فروش/خرید) برای نمایش جداگانه؛ امامی همچنان از TGJU می‌آید.
export function bonbastCoin(key) {
  if (!useLive() || !state.LIVE.bbCoins || key === 'emami') return null;
  const p = state.LIVE.bbCoins[key];
  return p && p.sell > 0 ? p : null;
}
export function bonbastCoinEmami() {
  if (!useLive() || !state.LIVE.bbCoins) return null;
  const p = state.LIVE.bbCoins.emami;
  return p && p.sell > 0 ? p : null;
}
// تشخیص «صفر اضافه» برای سکه‌ها: دو قیمت از یک خانواده باید نسبت وزنشان را داشته باشند.
export function weightMismatch(rows) {
  for (const [a, b] of rows) {
    const pa = coinPrice(a), pb = coinPrice(b);
    if (!(pa > 0) || !(pb > 0)) continue;
    const expected = E.COINS[a].weight / E.COINS[b].weight;
    if (Math.abs(pa / pb - expected) / expected > 0.4) return `${E.COINS[a].title} با وزنش نسبت به ${E.COINS[b].title} نمی‌خواند`;
  }
  return '';
}
export function coinWarning() {
  const bad = weightMismatch([['quarter', 'half'], ['half', 'emami'], ['emami', 'bahar']]);
  return bad ? `هشدار: ${bad}؛ صفر اضافه یا نرخ اشتباه را بررسی کنید.` : '';
}
// قیمت پیش‌فرض: امامی و بقیه از تنظیمات؛ پارسیان از گرم ۱۸ عیار
export function defaultCoinPrice(key) {
  if (key[0] === 'p' && E.PARSIAN[key]) {
    return Math.round(E.parsianPrice(rates().geram18, parseInt(key.slice(1), 10)));
  }
  return coinPrice(key) || '';
}

export function rateCaption(rec) {
  if (!rec) return 'نرخ در دسترس نیست';
  return sourceName(rec.src) + ' · ' + stampFa(rec.at);
}
export function manualRateCaption(label, at) {
  return label + ' · ' + (validTime(at) == null ? 'زمان ثبت نامشخص' : 'ثبت ' + stampFa(at));
}
export function goldRateCaption() {
  return useLive() ? rateCaption({ src: state.LIVE.src, at: state.LIVE.at }) : manualRateCaption('مظنه دستی', state.S.mazanehAt);
}
export function abshodeRateCaption() {
  return state.S.abshodeMode === 'derived'
    ? 'محاسبه از گرم ۲۴ · ' + goldRateCaption()
    : manualRateCaption('آب‌شده دستی', state.S.abshodeAt);
}
