/* دریافت خودکار نرخ (بدون کلید) — مبنای اصلی: فایل نرخ GitHub Actions
   پشتیبان‌ها: iran-market و priceto.day */
import { POP_URL, RATES_URL, PRICETO_URL, USDT_URL, RATES_ACCEPT_MS } from './config.js';
import { validNumber, validTime } from './util.js';

// اولویت: فایل نرخ اصلی (تومان)؛ پشتیبان: iran-market (تومان)؛ آخر: priceto.day (ریال ÷ ۱۰)
export async function getJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}
export function unpackFx(records) {
  const fx = {}, fxMeta = {};
  for (const [k, r] of Object.entries(records)) {
    fx[k] = r ? r.value : null;
    fxMeta[k] = r ? { src: r.src, at: r.at } : { src: 'unknown', at: null };
  }
  return { fx, fxMeta };
}
// نرخ ارز پشتیبان (ریال ÷ ۱۰ = تومان)
export async function priceto(sym) {
  const x = await getJSON(PRICETO_URL + sym).catch(() => null);
  const value = x && x.success ? validNumber(Number(x.price) / 10, 1e3, 1e8) : null;
  return value == null ? null : { value, src: 'priceto.day', at: validTime(Date.parse(x.time)) || Date.now() };
}
// تتر؛ این پاسخ timestamp ندارد، پس زمان دریافت ثبت می‌شود.
export async function usdtRate() {
  const x = await getJSON(USDT_URL).catch(() => null);
  const value = x && x.stats && x.stats['usdt-rls']
    ? validNumber(Number(x.stats['usdt-rls'].latest) / 10, 1e4, 1e7) : null;
  return value == null ? null : { value, src: 'usdt', at: Date.now() };
}
// فایل نرخ اصلی از GitHub Actions: عددها تومان‌اند؛ usd.sell = قیمت فروش صرافی (نرخ اصلی جدول).
// چند ساعت کهنه‌شدن فایل (مثلاً وقتی کرون GitHub دیر اجرا می‌شود) بهتر از عوض‌کردن مبنا به منبع دیگر است؛
// پس فایل تا RATES_ACCEPT_MS پذیرفته می‌شود و «کهنگی»اش در badge و زیرعنوان ستون‌ها دیده می‌شود.
export async function primaryRates() {
  const x = await getJSON(RATES_URL).catch(() => null);
  if (!x || typeof x !== 'object') return null;
  const at = validTime(Date.parse(x.fetchedAt));
  if (at == null || Date.now() - at > RATES_ACCEPT_MS || Date.now() - at < -10 * 60 * 1000) return null;
  const val = (v, lo, hi) => validNumber(v, lo, hi);
  const usd = val(x.usd && x.usd.sell, 1e5, 1e7);
  if (usd == null) return null;
  const pair = p => (p && val(p.sell, 1e6, 1e11) != null ? { sell: val(p.sell, 1e6, 1e11), buy: val(p.buy, 1e6, 1e11) } : null);
  const coins = {};
  for (const k of ['emami', 'bahar', 'half', 'quarter', 'gram']) { const p = pair(x[k]); if (p) coins[k] = p; }
  // usdBuy: ستون خرید دلار برای نمایش کنار نرخ اصلی
  return { at, usd, usdBuy: val(x.usd && x.usd.buy, 1e5, 1e7), eur: val(x.eur, 1e5, 1e7), gbp: val(x.gbp, 1e5, 1e7), aed: val(x.aed, 1e4, 1e7),
    gold18: val(x.gold18, 1e6, 1e9), coins };
}
/* ---------- خواندن پشتیبان‌ها ---------- */
async function iranMarket() {
  const ok = (v, lo, hi) => validNumber(v, lo, hi) != null;
  const d = await getJSON(POP_URL);
  const g = Array.isArray(d.data) && d.data.find(x => x.symbol === 'GOLD_18K_IRR');
  const c = Array.isArray(d.data) && d.data.find(x => x.symbol === 'COIN_EMAMI_IRR');
  const at = validTime(Date.parse(g && g.timestamp));
  if (!g || !ok(g.price, 1e6, 1e9) || at == null) throw new Error('فید نامعتبر');
  const pick = s => {
    const x = d.data.find(y => y.symbol === s);
    return ok(x && x.price, 1e4, 1e7) ? { value: x.price, src: 'iran-market', at: validTime(Date.parse(x.timestamp)) } : null;
  };
  return { geram18: g.price, at, coinEmami: ok(c && c.price, 1e7, 1e10) ? c.price : null,
    coinAt: validTime(Date.parse(c && c.timestamp)) || at, src: 'tgju (iran-market)',
    fx: { usd: pick('USD_IRR_FREE'), eur: pick('EUR_IRR_FREE'), gbp: pick('GBP_IRR_FREE'), aed: pick('AED_IRR_FREE') } };
}
async function pricetoFallback() {
  const ok = (v, lo, hi) => validNumber(v, lo, hi) != null;
  const [g, c] = await Promise.all([getJSON(PRICETO_URL + 'gold-18k'), getJSON(PRICETO_URL + 'coin-emami').catch(() => null)]);
  const at = validTime(Date.parse(g && g.time));
  if (!g || !g.success || !ok(g.price / 10, 1e6, 1e9) || at == null) throw new Error('نرخ نامعتبر');
  const coinPrice = c && c.success ? Number(c.price) / 10 : NaN;
  const [usd, eur, aed] = await Promise.all([priceto('usd'), priceto('euro'), priceto('aed')]);
  return { geram18: g.price / 10, at, coinEmami: ok(coinPrice, 1e7, 1e10) ? coinPrice : null,
    coinAt: validTime(Date.parse(c && c.time)) || at, src: 'priceto.day', fx: { usd, eur, aed } };
}

export async function fetchLive() {
  // مبنای اصلی: فایل نرخ؛ تا وقتی در پنجره‌ی قابل‌قبول است (RATES_ACCEPT_MS)
  // حتی اگر پشتیبان تازه‌تر باشد، مبنا عوض نمی‌شود؛ کهنگی با badge «قدیمی» نشان داده می‌شود.
  const bb = await primaryRates();
  if (bb && bb.gold18 != null) {
    const packed = unpackFx({ usd: { value: bb.usd, src: 'primary', at: bb.at },
      eur: bb.eur != null ? { value: bb.eur, src: 'primary', at: bb.at } : null,
      usdt: null, gbp: bb.gbp != null ? { value: bb.gbp, src: 'primary', at: bb.at } : null,
      aed: bb.aed != null ? { value: bb.aed, src: 'primary', at: bb.at } : null });
    const usdt = await usdtRate();
    if (usdt) { packed.fx.usdt = usdt.value; packed.fxMeta.usdt = { src: usdt.src, at: usdt.at }; }
    const bbCoins = bb.coins && Object.keys(bb.coins).length ? { ...bb.coins, src: 'primary', at: bb.at } : null;
    return { geram18: bb.gold18, coinEmami: bb.coins.emami ? bb.coins.emami.sell : null, coinAt: bb.at,
      ...packed, bbCoins, bbUsdBuy: bb.usdBuy, src: 'primary', at: bb.at };
  }
  // پشتیبان: iran-market و اگر آن هم نبود priceto.day
  let fb = null;
  try { fb = await iranMarket(); } catch (e) { fb = null; }
  if (!fb) { fb = await pricetoFallback(); }
  const usdt = await usdtRate();
  const fx = fb.fx || {};
  const packed = unpackFx({ usd: fx.usd || null, eur: fx.eur || null, gbp: fx.gbp || null, aed: fx.aed || null, usdt });
  return { geram18: fb.geram18, coinEmami: fb.coinEmami, coinAt: fb.coinAt, ...packed, bbCoins: null, bbUsdBuy: null, src: fb.src, at: fb.at };
}
