/*
 * کرال منبع نرخ سمت سرور (GitHub Actions):
 *   1) صفحه‌ی اصلی را می‌گیرد و توکن داخل اسکریپت get_data را استخراج می‌کند
 *      (param: "<hash>,<token>,YYYY-MM-DD-HH-MM-SS")
 *   2) همان param را به POST /json می‌فرستد
 *   3) مقادیر لازم را در قالب جمع‌وجور data/rates.json ذخیره می‌کند
 *
 * این منبع فقط POST قبول می‌کند و CORS ندارد؛ به همین دلیل مستقیم از مرورگر/اپ
 * قابل خواندن نیست و این اسکریپت نقش واسطه را دارد.
 *
 * خروجی:
 *   { fetchedAt, usd: {sell, buy}, eur, gbp, aed, gold18, emami: {sell, buy}, ... }
 *   عددها به تومان هستند؛ ستون 1 = فروش/ask و ستون 2 = خرید/bid در جدول منبع.
 */
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'data/rates.json');
const HISTORY = resolve(ROOT, 'data/history.json');
const HISTORY_DAYS = 8;
const HOME = 'https://www.bonbast.com/';
const JSON_URL = 'https://www.bonbast.com/json';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

// نگاشت نمادهای منبع به کلیدهای اپ؛ ستون 1 = فروش، 2 = خرید
const SINGLE = { usd: 'usd1', eur: 'eur1', gbp: 'gbp1', aed: 'aed1', gold18: 'gol18', mithqal: 'mithqal', ounce: 'ounce', bitcoin: 'bitcoin' };
const PAIRS = { usd: ['usd1', 'usd2'], eur: ['eur1', 'eur2'], gbp: ['gbp1', 'gbp2'], aed: ['aed1', 'aed2'], emami: ['emami1', 'emami12'], bahar: ['azadi1', 'azadi12'], half: ['azadi1_2', 'azadi1_22'], quarter: ['azadi1_4', 'azadi1_42'], gram: ['azadi1g', 'azadi1g2'] };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const num = v => { const n = Number(String(v ?? '').replace(/,/g, '').trim()); return Number.isFinite(n) && n > 0 ? n : null; };

async function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(label + ' timeout')), ms); });
  try { return await Promise.race([promise, timeout]); } finally { clearTimeout(timer); }
}

function cookiesFrom(res) {
  const raw = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  return raw.map(c => c.split(';')[0]).filter(Boolean).join('; ');
}

async function getToken() {
  const res = await withTimeout(fetch(HOME, {
    headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
    redirect: 'follow',
  }), 20000, 'home');
  if (!res.ok) throw new Error('home HTTP ' + res.status);
  const html = await res.text();
  const m = /param:\s*"([^"]+)"/.exec(html);
  if (!m) throw new Error('token not found in homepage');
  return { token: m[1], cookie: cookiesFrom(res) };
}

async function postJson(token, cookie) {
  const res = await withTimeout(fetch(JSON_URL, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json, text/javascript, */*; q=0.01',
      Origin: 'https://www.bonbast.com',
      Referer: HOME,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: 'param=' + encodeURIComponent(token),
    redirect: 'follow',
  }), 20000, 'json');
  if (!res.ok) throw new Error('/json HTTP ' + res.status);
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('invalid JSON (' + text.length + ' bytes)'); }
  if (!data || (typeof data === 'object' && Object.keys(data).length <= 2 && data.reset !== undefined)) throw new Error('token rejected (reset)');
  return data;
}

/** توکن را با یک تلاش دوباره می‌گیرد؛ اگر باز هم رد شد، خطا. */
async function fetchSource() {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { token, cookie } = await getToken();
      await sleep(300 + attempt * 400);
      const data = await postJson(token, cookie);
      if (num(data.usd1) == null && num(data.usd2) == null) throw new Error('no usd in response');
      return data;
    } catch (e) {
      lastErr = e;
      console.warn(`attempt ${attempt} failed: ${e.message}`);
      await sleep(1500 * attempt);
    }
  }
  throw lastErr;
}

function build(data) {
  const usd = PAIRS.usd.map(k => num(data[k]));
  if (usd[0] == null && usd[1] == null) throw new Error('usd missing');
  const pairs = {};
  for (const [key, [s, b]] of Object.entries(PAIRS)) {
    const sell = num(data[s]), buy = num(data[b]);
    if (sell != null || buy != null) pairs[key] = { sell, buy };
  }
  const out = {
    fetchedAt: new Date().toISOString(),
    // زمان اعلامی خود منبع (ساعت شمسی/تهران) برای بررسی تازگی
    siteTime: data.last_modified || null,
    siteTimeFa: [data.year, data.month, data.day, data.hour, data.minute, data.second].every(v => v != null)
      ? `${data.year}/${String(data.month).padStart(2, '0')}/${String(data.day).padStart(2, '0')} ${String(data.hour).padStart(2, '0')}:${String(data.minute).padStart(2, '0')}` : null,
    usd: { sell: usd[0], buy: usd[1] },
    eur: num(data.eur1), gbp: num(data.gbp1), aed: num(data.aed1),
    gold18: num(data.gol18), mithqal: num(data.mithqal),
    emami: { sell: num(data.emami1), buy: num(data.emami12) },
    bahar: { sell: num(data.azadi1), buy: num(data.azadi12) },
    half: { sell: num(data.azadi1_2), buy: num(data.azadi1_22) },
    quarter: { sell: num(data.azadi1_4), buy: num(data.azadi1_42) },
    gram: { sell: num(data.azadi1g), buy: num(data.azadi1g2) },
  };
  return out;
}

// تاریخچه یک‌ساعته قیمت گرم ۱۸ عیار برای نمودار هفتگی: [زمان میلی‌ثانیه، قیمت تومان]
async function appendHistory(out) {
  const at = Date.parse(out.fetchedAt);
  const g = num(out.gold18);
  if (!Number.isFinite(at) || g == null) return;
  let points = [];
  try {
    const prev = JSON.parse(await readFile(HISTORY, 'utf8'));
    if (Array.isArray(prev.points)) points = prev.points.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  } catch { /* اولین بار */ }
  const hour = Math.floor(at / 3600000);
  const last = points[points.length - 1];
  if (last && Math.floor(last[0] / 3600000) === hour) points[points.length - 1] = [at, Math.round(g)];
  else points.push([at, Math.round(g)]);
  const cutoff = at - HISTORY_DAYS * 86400000;
  points = points.filter(p => p[0] >= cutoff).sort((a, b) => a[0] - b[0]);
  await writeFile(HISTORY, JSON.stringify({ points }) + '\n', 'utf8');
}
async function main() {
  let out;
  try {
    out = build(await fetchSource());
    // مقدارها تومان‌اند؛ بازه‌ی معقول فقط برای دور ریختن داده‌ی آشکارا خراب است.
    if (!(out.usd.sell >= 150000 && out.usd.sell <= 2000000)) throw new Error('usd out of range: ' + out.usd.sell);
  } catch (e) {
    console.error('rates fetch failed:', e.message);
    // فایل قبلی معتبر می‌ماند؛ خروج غیرصفر باعث می‌شود workflow قرمز شود ولی کامیت نمی‌شود.
    process.exit(1);
  }
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(out, null, 1) + '\n', 'utf8');
  await appendHistory(out);
  console.log('wrote', OUT, 'usd', out.usd, 'gold18', out.gold18, 'emami', out.emami, 'siteTime', out.siteTime);
}

main().catch(e => { console.error(e); process.exit(1); });
