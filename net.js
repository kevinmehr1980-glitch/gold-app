/* دریافت خودکار نرخ (بدون کلید) از iran-market، priceto.day و نوبیتکس */
import { POP_URL, PRICETO_URL, NOBITEX_URL } from './config.js';
import { validNumber, validTime } from './util.js';

// اولویت: iran-market (تومان)؛ پشتیبان: priceto.day (ریال، تقسیم بر ۱۰)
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
// نرخ ارز از priceto.day (ریال ÷ ۱۰ = تومان)
export async function priceto(sym) {
  const x = await getJSON(PRICETO_URL + sym).catch(() => null);
  const value = x && x.success ? validNumber(Number(x.price) / 10, 1e3, 1e8) : null;
  return value == null ? null : { value, src: 'priceto.day', at: validTime(Date.parse(x.time)) || Date.now() };
}
// تتر از نوبیتکس؛ این پاسخ timestamp ندارد، پس زمان دریافت ثبت می‌شود.
export async function nobitexUsdt() {
  const x = await getJSON(NOBITEX_URL).catch(() => null);
  const value = x && x.stats && x.stats['usdt-rls']
    ? validNumber(Number(x.stats['usdt-rls'].latest) / 10, 1e4, 1e7) : null;
  return value == null ? null : { value, src: 'nobitex', at: Date.now() };
}
export async function fetchLive() {
  const ok = (v, lo, hi) => validNumber(v, lo, hi) != null;
  try {
    const d = await getJSON(POP_URL);
    const g = Array.isArray(d.data) && d.data.find(x => x.symbol === 'GOLD_18K_IRR');
    const c = Array.isArray(d.data) && d.data.find(x => x.symbol === 'COIN_EMAMI_IRR');
    const at = validTime(Date.parse(g && g.timestamp));
    if (!g || !ok(g.price, 1e6, 1e9) || at == null) throw new Error('فید نامعتبر');
    const pick = s => {
      const x = d.data.find(y => y.symbol === s);
      return ok(x && x.price, 1e4, 1e7) ? { value: x.price, src: 'iran-market', at: validTime(Date.parse(x.timestamp)) } : null;
    };
    const [usdtLive, aed] = await Promise.all([nobitexUsdt(), priceto('aed')]);
    const packed = unpackFx({ usd: pick('USD_IRR_FREE'), eur: pick('EUR_IRR_FREE'), usdt: usdtLive || pick('USDT_IRR'), aed });
    return { geram18: g.price, coinEmami: ok(c && c.price, 1e7, 1e10) ? c.price : null,
      coinAt: validTime(Date.parse(c && c.timestamp)) || at, ...packed, src: 'tgju (iran-market)', at };
  } catch (e1) {
    const [g, c] = await Promise.all([getJSON(PRICETO_URL + 'gold-18k'), getJSON(PRICETO_URL + 'coin-emami').catch(() => null)]);
    const at = validTime(Date.parse(g && g.time));
    if (!g || !g.success || !ok(g.price / 10, 1e6, 1e9) || at == null) throw new Error('نرخ نامعتبر');
    const coinPrice = c && c.success ? Number(c.price) / 10 : NaN;
    const [usd, eur, usdt, aed] = await Promise.all([priceto('usd'), priceto('euro'), nobitexUsdt(), priceto('aed')]);
    const packed = unpackFx({ usd, eur, usdt, aed });
    return { geram18: g.price / 10, coinEmami: ok(coinPrice, 1e7, 1e10) ? coinPrice : null,
      coinAt: validTime(Date.parse(c && c.time)) || at, ...packed, src: 'priceto.day', at };
  }
}
