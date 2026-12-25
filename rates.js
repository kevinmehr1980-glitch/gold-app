/* نرخ‌های مشتق، هشدارهای نرخ و برچسب زمان به‌روزرسانی */
import { state } from './config.js';
import { validTime } from './util.js';
import { stampFa } from './format.js';

const E = window.GoldEngine;

// همه نرخ‌ها بر پایه قیمت هر گرم طلای ۱۸ عیار هستند: خودکار از فید یا دستی از تنظیمات
export function useLive() { return state.S.auto && !!state.LIVE; }
export function rates() {
  return E.ratesFromGeram18(useLive() ? state.LIVE.geram18 : state.S.geram18);
}
export function coinPrice(key) {
  // مبنای اصلی برای همه سکه‌ها؛ در نبود آن امامی از پشتیبان و بقیه از تنظیمات
  const bb = useLive() && state.LIVE.bbCoins ? state.LIVE.bbCoins[key] : null;
  if (bb && bb.sell > 0) return bb.sell;
  return useLive() && key === 'emami' && state.LIVE.coinEmami ? state.LIVE.coinEmami : state.S.coins[key];
}
// سکه‌های فایل نرخ اصلی (فروش/خرید)؛ مبنای اصلی همه سکه‌ها.
export function primaryCoin(key) {
  if (!useLive() || !state.LIVE.bbCoins) return null;
  const p = state.LIVE.bbCoins[key];
  return p && p.sell > 0 ? p : null;
}
// تشخیص «صفر اضافه» برای سکه‌ها: دو قیمت از یک خانواده باید نسبت وزنشان را داشته باشند.
export function weightMismatch(rows) {
  for (const [a, b] of rows) {
    const pa = coinPrice(a), pb = coinPrice(b);
    if (!(pa > 0) || !(pb > 0)) continue;
    const expected = E.COINS[a].weight / E.COINS[b].weight;
    if (Math.abs(pa / pb - expected) / expected > 0.4) return `قیمت ${E.COINS[a].title} با وزنش نسبت به ${E.COINS[b].title} جور درنمی‌آید`;
  }
  return '';
}
export function coinWarning() {
  const bad = weightMismatch([['quarter', 'half'], ['half', 'emami'], ['emami', 'bahar']]);
  return bad ? `${bad}. صفر اضافه یا اشتباه تایپی را بررسی کنید.` : '';
}
// قیمت پیش‌فرض: امامی و بقیه از تنظیمات؛ پارسیان از گرم ۱۸ عیار
export function defaultCoinPrice(key) {
  if (key[0] === 'p' && E.PARSIAN[key]) {
    return Math.round(E.parsianPrice(rates().geram18, parseInt(key.slice(1), 10)));
  }
  return coinPrice(key) || '';
}

export function rateCaption(rec) {
  if (!rec) return 'نرخی در دسترس نیست';
  return 'به‌روزرسانی ' + stampFa(rec.at);
}
export function manualRateCaption(label, at) {
  return label + ' · ' + (validTime(at) == null ? 'زمان ثبت مشخص نیست' : 'ثبت در ' + stampFa(at));
}
export function goldRateCaption() {
  return useLive() ? rateCaption({ src: state.LIVE.src, at: state.LIVE.at }) : manualRateCaption('نرخ دستی', state.S.geram18At);
}
