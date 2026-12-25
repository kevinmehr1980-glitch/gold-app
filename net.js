/* دریافت خودکار نرخ (بدون کلید) — مبنای اصلی: فایل نرخ GitHub Actions
   پشتیبان‌ها: فید خارجی الف و ب */
import { BACKUP_A_URL, RATES_URL, BACKUP_B_URL, USDT_URL } from './config.js';
import { validNumber, validTime } from './util.js';
import { RANGES, validInRange, isAcceptableTime } from './freshness-core.js';

// اولویت: فایل نرخ اصلی (تومان)؛ پشتیبان الف (تومان)؛ آخر: پشتیبان ب (ریال ÷ ۱۰)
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
export async function backupBQuote(sym) {
  const x = await getJSON(BACKUP_B_URL + sym).catch(() => null);
  const value = x && x.success ? validNumber(Number(x.price) / 10, 1e3, 1e8) : null;
  const at = validTime(Date.parse(x && x.time));
  return value == null || !isAcceptableTime(at) ? null : { value, src: 'backup-b', at };
}
// تتر؛ این پاسخ timestamp ندارد، پس زمان دریافت ثبت می‌شود.
export async function usdtRate() {
  const x = await getJSON(USDT_URL).catch(() => null);
  const value = x && x.stats && x.stats['usdt-rls']
    ? validNumber(Number(x.stats['usdt-rls'].latest) / 10, RANGES.usdt[0], RANGES.usdt[1]) : null;
  return value == null ? null : { value, src: 'usdt', at: Date.now() };
}
// فایل نرخ اصلی از GitHub Actions: عددها تومان‌اند؛ usd.sell = قیمت فروش صرافی (نرخ اصلی جدول).
// چند ساعت کهنه‌شدن فایل (مثلاً وقتی کرون GitHub دیر اجرا می‌شود) بهتر از عوض‌کردن مبنا به منبع دیگر است؛
// پس فایل تا RATES_ACCEPT_MS پذیرفته می‌شود و «کهنگی»اش در badge و زیرعنوان ستون‌ها دیده می‌شود.
export async function primaryRates() {
  const x = await getJSON(RATES_URL).catch(() => null);
  if (!x || typeof x !== 'object') return null;
  const at = validTime(Date.parse(x.fetchedAt));
  if (at == null || !isAcceptableTime(at)) return null;
  const val = (v, key) => validNumber(v, RANGES[key][0], RANGES[key][1]);
  const usd = val(x.usd && x.usd.sell, 'usd');
  if (usd == null) return null;
  const pair = (p, key) => (p && val(p.sell, key) != null
    ? { sell: val(p.sell, key), buy: val(p.buy, key + '_buy') } : null);
  const coins = {};
  for (const k of ['emami', 'bahar', 'half', 'quarter', 'gram']) {
    const p = pair(x[k], 'coin_' + k);
    if (p) coins[k] = p;
  }
  // usdBuy: ستون خرید دلار برای نمایش کنار نرخ اصلی
  return { at, usd, usdBuy: val(x.usd && x.usd.buy, 'usd_buy'), eur: val(x.eur, 'eur'), gbp: val(x.gbp, 'gbp'),
    aed: val(x.aed, 'aed'), gold18: val(x.gold18, 'gold18'), mithqal: val(x.mithqal, 'mithqal'), coins };
}
/* ---------- خواندن پشتیبان‌ها ---------- */
async function backupA() {
  const ok = (v, key) => validInRange(v, RANGES[key]);
  const d = await getJSON(BACKUP_A_URL);
  const g = Array.isArray(d.data) && d.data.find(x => x.symbol === 'GOLD_18K_IRR');
  const c = Array.isArray(d.data) && d.data.find(x => x.symbol === 'COIN_EMAMI_IRR');
  const at = validTime(Date.parse(g && g.timestamp));
  if (!g || !ok(g.price, 'gold18') || !isAcceptableTime(at)) throw new Error('فید نامعتبر');
  const pick = (s, key) => {
    const x = d.data.find(y => y.symbol === s);
    const t = validTime(Date.parse(x && x.timestamp));
    return ok(x && x.price, key) && isAcceptableTime(t) ? { value: x.price, src: 'backup-a', at: t } : null;
  };
  const coinAt = validTime(Date.parse(c && c.timestamp));
  return { geram18: g.price, at, coinEmami: ok(c && c.price, 'coin_emami') ? c.price : null,
    coinAt: coinAt != null && isAcceptableTime(coinAt) ? coinAt : at, src: 'backup-a',
    fx: { usd: pick('USD_IRR_FREE', 'usd'), eur: pick('EUR_IRR_FREE', 'eur'), gbp: pick('GBP_IRR_FREE', 'gbp'), aed: pick('AED_IRR_FREE', 'aed') } };
}
async function backupB() {
  const ok = (v, key) => validInRange(v, RANGES[key]);
  const [g, c] = await Promise.all([getJSON(BACKUP_B_URL + 'gold-18k'), getJSON(BACKUP_B_URL + 'coin-emami').catch(() => null)]);
  const at = validTime(Date.parse(g && g.time));
  if (!g || !g.success || !ok(g.price / 10, 'gold18') || !isAcceptableTime(at)) throw new Error('نرخ نامعتبر');
  const coinPrice = c && c.success ? Number(c.price) / 10 : NaN;
  const coinAt = validTime(Date.parse(c && c.time));
  const [usd, eur, aed] = await Promise.all([backupBQuote('usd'), backupBQuote('euro'), backupBQuote('aed')]);
  return { geram18: g.price / 10, at, coinEmami: ok(coinPrice, 'coin_emami') ? coinPrice : null,
    coinAt: coinAt != null && isAcceptableTime(coinAt) ? coinAt : at, src: 'backup-b', fx: { usd, eur, aed } };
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
    return { geram18: bb.gold18, mithqal: bb.mithqal, coinEmami: bb.coins.emami ? bb.coins.emami.sell : null, coinAt: bb.at,
      ...packed, bbCoins, bbUsdBuy: bb.usdBuy, src: 'primary', at: bb.at };
  }
  // پشتیبان: فید الف و اگر آن هم نبود فید ب
  let fb = null;
  try { fb = await backupA(); } catch (e) { fb = null; }
  if (!fb) { fb = await backupB(); }
  const usdt = await usdtRate();
  const fx = fb.fx || {};
  const packed = unpackFx({ usd: fx.usd || null, eur: fx.eur || null, gbp: fx.gbp || null, aed: fx.aed || null, usdt });
  return { geram18: fb.geram18, coinEmami: fb.coinEmami, coinAt: fb.coinAt, ...packed, bbCoins: null, bbUsdBuy: null, src: fb.src, at: fb.at };
}
