/* قالب‌بندی اعداد و زمان به فارسی */
import { validTime } from './util.js';

const nf = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
const nfSmall = new Intl.NumberFormat('fa-IR', { maximumSignificantDigits: 4, maximumFractionDigits: 9 });
const nfWeight = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 4 });
export const fmt = n => nf.format(Math.round(n));
export const fmt2 = n => nf2.format(n);
export const fa = s => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
export const unfa = s => String(s)
  .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[,،٬.\s%٪]/g, '').replace(/٫/g, '.');
export const tomans = n => fmt(n) + ' <small>تومان</small>';

// در محاسبه بودجه دو رقم اعشار اختلاف مبلغ محسوس ایجاد می‌کند؛ وزن تا چهار رقم نمایش داده می‌شود.
// مبالغ کوچک نباید به «۰ گرم» گرد شوند؛ معادل سوت هم کمک به خوانایی است.
export function gramText(grams) {
  return grams > 0 && grams < 0.01
    ? `${nfSmall.format(grams)} گرم (${fmt2(grams * 1000)} سوت)`
    : `${nfWeight.format(grams)} گرم`;
}
export function sourceName(src) {
  return { 'tgju (iran-market)': 'TGJU / iran-market', 'iran-market': 'TGJU / iran-market',
    'priceto.day': 'priceto.day', nobitex: 'نوبیتکس', bonbast: 'bonbast' }[src] || 'منبع قبلی (نامشخص)';
}
export function timeFa(ms) {
  return validTime(ms) == null ? 'زمان نامشخص' : new Date(ms).toLocaleTimeString('fa-IR',
    { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' });
}
export function stampFa(ms) {
  if (validTime(ms) == null) return 'زمان نامشخص';
  const day = value => new Date(value).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' });
  return day(ms) === day(Date.now()) ? timeFa(ms) : new Date(ms).toLocaleDateString('fa-IR',
    { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }) + ' · ' + timeFa(ms);
}
