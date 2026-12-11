/* اپ محاسبه طلا — منطق رابط کاربری */
'use strict';

const E = window.GoldEngine;

/* ---------- ذخیره‌سازی تنظیمات ---------- */
const DEFAULTS = {
  mazaneh: 114098000,
  abshode: 34950000,
  coins: { emami: 263320000, bahar: 260000000, baharOld: 258000000, half: 131000000, quarter: 108000000, gram: 39000000 },
  ojrat: 7, sood: 7, tax: 9, fee: 1,
  auto: true, // نرخ خودکار از اینترنت (false = دستی)
};
const LS_KEY = 'goldyab.settings.v1';
const LS_LIVE = 'goldyab.live.v1';
const POP_URL = 'https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/popular.json';
const PRICETO_URL = 'https://api.priceto.day/v1/latest/irr/';
const LIVE_EVERY_MS = 15 * 60 * 1000;
const USDT_EVERY_MS = 60 * 1000; // تتر ۲۴ ساعته است؛ هر دقیقه از نوبیتکس
const NOBITEX_URL = 'https://apiv2.nobitex.ir/market/stats?srcCurrency=usdt&dstCurrency=rls';
const LIVE_ERROR_NETWORK = 'دریافت نرخ ناموفق بود؛ نرخ ذخیره‌شده، یا در نبود آن نرخ دستی، استفاده می‌شود';
const LIVE_ERROR_STORAGE = 'نرخ دریافت شد، اما ذخیره آن ممکن نبود؛ پس از بستن صفحه پاک می‌شود';

let storageWarning = false;
function storageGet(key) {
  try { return localStorage.getItem(key); } catch (e) { storageWarning = true; return null; }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch (e) { storageWarning = true; return false; }
}
function storageRemove(key) {
  try { localStorage.removeItem(key); } catch (e) { storageWarning = true; }
}
function validNumber(v, min, max) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}
function validTime(v) {
  return Number.isFinite(v) && v > Date.UTC(2020, 0, 1) && v < Date.now() + 86400000 ? v : null;
}
function loadSettings() {
  const d = structuredClone(DEFAULTS);
  try {
    const s = JSON.parse(storageGet(LS_KEY) || 'null');
    if (!s || typeof s !== 'object') return d;
    const n = (v, min, max, fallback) => validNumber(v, min, max) ?? fallback;
    d.mazaneh = n(s.mazaneh, 1, 1e12, d.mazaneh);
    d.abshode = n(s.abshode, 1, 1e11, d.abshode);
    for (const k of ['ojrat', 'sood', 'tax', 'fee']) d[k] = n(s[k], 0, 100, d[k]);
    for (const k of Object.keys(d.coins)) d.coins[k] = n(s.coins && s.coins[k], 1, 1e12, d.coins[k]);
    if (typeof s.auto === 'boolean') d.auto = s.auto;
  } catch (e) { /* JSON خراب یا حافظه در دسترس نیست → مقادیر امن پیش‌فرض */ }
  return d;
}
function saveSettings(s) { return storageSet(LS_KEY, JSON.stringify(s)); }

let S = loadSettings();

// نرخ ذخیره‌شده هم مانند ورودی خارجی اعتبارسنجی می‌شود.
function normalizeLive(data) {
  if (!data || typeof data !== 'object') return null;
  const geram18 = validNumber(data.geram18, 1e6, 1e9);
  const at = validTime(data.at);
  if (geram18 == null || at == null) return null;
  const src = ['tgju (iran-market)', 'priceto.day'].includes(data.src) ? data.src : 'unknown';
  const fx = {}, fxMeta = {};
  for (const k of ['usd', 'usdt', 'eur', 'aed']) {
    fx[k] = validNumber(data.fx && data.fx[k], 1e3, 1e7);
    const m = data.fxMeta && data.fxMeta[k];
    fxMeta[k] = {
      src: m && ['iran-market', 'priceto.day', 'nobitex'].includes(m.src) ? m.src : 'unknown',
      at: m ? validTime(m.at) : null,
    };
  }
  return { geram18, coinEmami: validNumber(data.coinEmami, 1e7, 1e10),
    coinAt: validTime(data.coinAt) || at, fx, fxMeta, src, at };
}
function loadLive() {
  try { return normalizeLive(JSON.parse(storageGet(LS_LIVE) || 'null')); } catch (e) { return null; }
}
let LIVE = loadLive();
let liveError = '';
let liveBusy = false;
let usdtBusy = false;
let lastLiveAttempt = 0;

/* ---------- قالب‌بندی اعداد ---------- */
const nf = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
const nfSmall = new Intl.NumberFormat('fa-IR', { maximumSignificantDigits: 4, maximumFractionDigits: 9 });
const fmt = n => nf.format(Math.round(n));
const fmt2 = n => nf2.format(n);
// مبالغ کوچک نباید به «۰ گرم» گرد شوند؛ معادل سوت هم کمک به خوانایی است.
function gramText(grams) {
  return grams > 0 && grams < 0.01
    ? `${nfSmall.format(grams)} گرم (${fmt2(grams * 1000)} سوت)`
    : `${fmt2(grams)} گرم`;
}
const fa = s => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const unfa = s => String(s)
  .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[,،٬\s]/g, '').replace(/٫/g, '.');
// جداکننده سه‌رقمی همه فیلدهای عددی با حفظ اعشار و محل مکان‌نما؛ ورودی نامعتبر خطا می‌گیرد.
function groupNumericInput(el) {
  const raw = el.value, caret = el.selectionStart;
  const normalized = unfa(raw);
  if (!/^\d*\.?\d*$/.test(normalized)) return;
  const dot = normalized.indexOf('.');
  const integer = dot < 0 ? normalized : normalized.slice(0, dot);
  const fraction = dot < 0 ? null : normalized.slice(dot + 1);
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  const formatted = fa(grouped) + (fraction === null ? '' : '٫' + fa(fraction));
  el.value = formatted;
  if (caret != null) {
    let significantAfterCaret = unfa(raw.slice(caret)).replace(/[^\d.]/g, '').length;
    let pos = formatted.length;
    while (significantAfterCaret > 0 && pos > 0) {
      pos--;
      if (/[\d.]/.test(unfa(formatted[pos]))) significantAfterCaret--;
    }
    // مکان‌نما قبل از جداکننده بماند تا Backspace خود رقم را حذف کند، نه فقط «٬» را.
    if (formatted[pos - 1] === '٬') pos--;
    el.setSelectionRange(pos, pos);
  }
}
function readNumber(id, min = 0, max = 1e15) {
  const el = $(id), raw = el.value.trim();
  if (!raw) { el.removeAttribute('aria-invalid'); return 0; }
  const n = Number(unfa(raw));
  const valid = Number.isFinite(n) && n >= min && n <= max;
  el.setAttribute('aria-invalid', String(!valid));
  return valid ? n : null;
}
function setInput(id, value) {
  const el = $(id);
  el.value = String(value);
  if (el.matches('input[inputmode="decimal"], input[inputmode="numeric"]')) groupNumericInput(el);
  el.removeAttribute('aria-invalid');
}
function showError(el, text) { el.replaceChildren(); el.textContent = text; el.hidden = false; }
function sourceName(src) {
  return { 'tgju (iran-market)': 'TGJU / iran-market', 'iran-market': 'TGJU / iran-market',
    'priceto.day': 'priceto.day', nobitex: 'نوبیتکس' }[src] || 'منبع قبلی (نامشخص)';
}
function timeFa(ms) {
  return validTime(ms) == null ? 'زمان نامشخص' : new Date(ms).toLocaleTimeString('fa-IR',
    { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' });
}
function rateCaption(rec) {
  if (!rec) return 'نرخ در دسترس نیست';
  let stamp = 'زمان نامشخص';
  if (validTime(rec.at) != null) {
    const day = ms => new Date(ms).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' });
    stamp = day(rec.at) === day(Date.now()) ? timeFa(rec.at) : new Date(rec.at).toLocaleDateString('fa-IR',
      { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }) + ' · ' + timeFa(rec.at);
  }
  return sourceName(rec.src) + ' · ' + stamp;
}
const $ = id => document.getElementById(id);
const tomans = n => fmt(n) + ' <small>تومان</small>';

/* ---------- نرخ‌های مشتق ---------- */
// حالت خودکار: گرم ۱۸ از فید؛ نرخ آب‌شده از تنظیم دستی (فید آب‌شده ندارد)
function useLive() { return S.auto && !!LIVE; }
function rates() {
  if (useLive()) {
    const r = E.ratesFromGeram18(LIVE.geram18);
    // فید آب‌شده ندارد؛ نرخ دستی کاربر در هر دو حالت خودکار و دستی اعمال می‌شود.
    r.abshode = S.abshode;
    return r;
  }
  const r = E.ratesFromMazaneh(S.mazaneh);
  r.abshode = S.abshode;
  return r;
}
function coinPrice(key) {
  return useLive() && key === 'emami' && LIVE.coinEmami ? LIVE.coinEmami : S.coins[key];
}

/* ---------- دریافت خودکار نرخ (بدون کلید) ---------- */
// اولویت: iran-market (تومان)؛ پشتیبان: priceto.day (ریال، تقسیم بر ۱۰)
async function getJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}
function unpackFx(records) {
  const fx = {}, fxMeta = {};
  for (const [k, r] of Object.entries(records)) {
    fx[k] = r ? r.value : null;
    fxMeta[k] = r ? { src: r.src, at: r.at } : { src: 'unknown', at: null };
  }
  return { fx, fxMeta };
}
// نرخ ارز از priceto.day (ریال ÷ ۱۰ = تومان)
async function priceto(sym) {
  const x = await getJSON(PRICETO_URL + sym).catch(() => null);
  const value = x && x.success ? validNumber(Number(x.price) / 10, 1e3, 1e8) : null;
  return value == null ? null : { value, src: 'priceto.day', at: validTime(Date.parse(x.time)) || Date.now() };
}
// تتر از نوبیتکس؛ این پاسخ timestamp ندارد، پس زمان دریافت ثبت می‌شود.
async function nobitexUsdt() {
  const x = await getJSON(NOBITEX_URL).catch(() => null);
  const value = x && x.stats && x.stats['usdt-rls']
    ? validNumber(Number(x.stats['usdt-rls'].latest) / 10, 1e4, 1e7) : null;
  return value == null ? null : { value, src: 'nobitex', at: Date.now() };
}
async function fetchLive() {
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
// اگر مقدار پیش‌فرض سکه در فیلد مانده، با تغییر نرخ هم به‌روز شود (ورودی کاربر دست نمی‌خورد)
function withCoinDefault(change) {
  const before = defaultCoinPrice(coinKey);
  change();
  if (Number(unfa($('c-price').value)) === before) setInput('c-price', defaultCoinPrice(coinKey));
}
async function refreshLive() {
  if (!S.auto) { renderAll(); return; }
  if (liveBusy) return;
  liveBusy = true;
  lastLiveAttempt = Date.now();
  renderStatus('در حال دریافت…');
  try {
    const d = await fetchLive();
    withCoinDefault(() => { LIVE = normalizeLive(d); });
    if (!LIVE) throw new Error('اعتبارسنجی نرخ ناموفق بود');
    const saved = storageSet(LS_LIVE, JSON.stringify(LIVE));
    liveError = saved ? '' : LIVE_ERROR_STORAGE;
  } catch (e) {
    liveError = LIVE_ERROR_NETWORK;
  } finally { liveBusy = false; }
  renderAll();
}
// نشان کوتاه زمان طلا؛ منبع و زمان هر ردیف داخل خود ردیف نمایش داده می‌شود.
function renderStatus(extra) {
  const b = $('badge');
  let text, title = '';
  const stale = LIVE && Date.now() - LIVE.at > 2 * 60 * 60 * 1000;
  if (extra) text = extra;
  else if (!S.auto) text = 'دستی';
  else if (LIVE) {
    const day = (ms) => new Date(ms).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' });
    const dp = day(LIVE.at) === day(Date.now()) ? '' : new Date(LIVE.at).toLocaleDateString('fa-IR', { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }) + ' · ';
    text = `طلا${stale ? ' (قدیمی)' : ''}: ${dp}${timeFa(LIVE.at)}`;
    title = sourceName(LIVE.src);
  }
  else text = 'در انتظار نرخ · دستی';
  if (liveError) {
    text = LIVE_ERROR_NETWORK === liveError ? (LIVE ? 'خطای دریافت · نرخ قبلی' : 'خطای دریافت · نرخ دستی') : 'دریافت شد · ذخیره نشد';
    b.classList.add('err'); title = liveError;
  } else b.classList.remove('err');
  b.classList.toggle('stale', !!stale && S.auto);
  b.textContent = text;
  b.title = [title, storageWarning ? 'حافظه مرورگر در دسترس نیست' : ''].filter(Boolean).join(' — ');
}

/* ---------- تب‌ها ---------- */
const tabNav = document.querySelector('nav.tabs');
tabNav.setAttribute('role', 'tablist');
tabNav.setAttribute('aria-label', 'بخش‌های اصلی');
const tabButtons = [...tabNav.querySelectorAll('button')];
function activateTab(btn) {
  tabButtons.forEach(b => {
    const selected = b === btn;
    b.classList.toggle('active', selected);
    b.setAttribute('aria-selected', String(selected));
    b.tabIndex = selected ? 0 : -1;
    $('page-' + b.dataset.tab).classList.toggle('active', selected);
  });
  window.scrollTo(0, 0);
}
tabButtons.forEach((btn, i) => {
  btn.id = 'tab-' + btn.dataset.tab;
  btn.setAttribute('role', 'tab');
  btn.setAttribute('aria-controls', 'page-' + btn.dataset.tab);
  const page = $('page-' + btn.dataset.tab);
  page.setAttribute('role', 'tabpanel');
  page.setAttribute('aria-labelledby', btn.id);
  btn.addEventListener('click', () => activateTab(btn));
  btn.addEventListener('keydown', e => {
    let next;
    if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabButtons.length - 1;
    else if (e.key === 'ArrowLeft') next = (i + 1) % tabButtons.length;
    else if (e.key === 'ArrowRight') next = (i - 1 + tabButtons.length) % tabButtons.length;
    else return;
    e.preventDefault(); activateTab(tabButtons[next]); tabButtons[next].focus();
  });
});
activateTab(tabButtons.find(b => b.classList.contains('active')) || tabButtons[0]);

/* ---------- تم ---------- */
function applyTheme(t) {
  document.documentElement.dataset.theme = t === 'light' ? 'light' : 'dark';
  $('themeBtn').textContent = t === 'light' ? '🌙' : '☀️';
  $('themeBtn').setAttribute('aria-label', t === 'light' ? 'فعال‌کردن تم تیره' : 'فعال‌کردن تم روشن');
  $('themeBtn').title = $('themeBtn').getAttribute('aria-label');
  document.querySelector('meta[name="theme-color"]').content = t === 'light' ? '#f6f3ec' : '#0f1115';
  storageSet('goldyab.theme', t === 'light' ? 'light' : 'dark');
}
$('themeBtn').addEventListener('click', () =>
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));
applyTheme(storageGet('goldyab.theme') || 'dark');

/* ---------- تب نرخ‌ها ---------- */
// ارز: قیمت، منبع و زمان هر ردیف مستقل نمایش داده می‌شود.
function renderFx() {
  const fx = useLive() ? LIVE.fx : null;
  $('fxCard').hidden = !fx;
  if (!fx) return;
  const rows = [['دلار آمریکا', 'usd'], ['تتر (USDT)', 'usdt'], ['یورو', 'eur'], ['درهم امارات', 'aed']];
  $('fxRates').replaceChildren();
  for (const [label, key] of rows) {
    const row = document.createElement('div'); row.className = 'rate-row';
    const lbl = document.createElement('span'); lbl.className = 'lbl'; lbl.textContent = label;
    const meta = document.createElement('small'); meta.className = 'rate-meta'; meta.textContent = rateCaption(LIVE.fxMeta[key]);
    lbl.append(meta);
    const val = document.createElement('span'); val.className = 'val'; val.innerHTML = fx[key] != null ? tomans(fx[key]) : '—';
    row.append(lbl, val); $('fxRates').append(row);
  }
}
// تتر هر دقیقه؛ بدون درخواست همزمان تکراری
async function refreshUsdt() {
  if (!S.auto || liveBusy || usdtBusy || !LIVE || !LIVE.fx) return;
  usdtBusy = true;
  try {
    const u = await nobitexUsdt();
    if (!u || !LIVE || !LIVE.fx) return;
    LIVE.fx.usdt = u.value;
    LIVE.fxMeta.usdt = { src: u.src, at: u.at };
    const saved = storageSet(LS_LIVE, JSON.stringify(LIVE));
    if (saved && liveError === LIVE_ERROR_STORAGE) liveError = '';
    renderFx(); renderStatus();
  } finally { usdtBusy = false; }
}

function renderRates() {
  const r = rates();
  $('r-mazaneh').innerHTML = tomans(r.mazaneh);
  $('r-g18').innerHTML = tomans(r.geram18);
  $('r-g24').innerHTML = tomans(r.geram24);
  $('r-mazaneh-meta').textContent = useLive() ? 'محاسبه‌شده از گرم ۱۸' : 'ورودی دستی';
  $('r-g18-meta').textContent = useLive() ? rateCaption({ src: LIVE.src, at: LIVE.at }) : 'محاسبه‌شده از مظنه دستی';
  $('r-g24-meta').textContent = 'محاسبه‌شده از گرم ۱۸؛ نرخ آب‌شده جدا در تنظیمات است';

  const bubble18 = r.geram18 - r.abshode * 0.75;
  const el = $('r-bubble18');
  if (r.abshode > 0 && Math.abs(bubble18) > 1000) {
    const pct = (bubble18 / (r.abshode * 0.75)) * 100;
    el.textContent = 'حباب نسبت به آب‌شده ' + fmt2(pct) + '٪';
    el.className = bubble18 > 0 ? 'bubble-pos' : 'bubble-neg';
  } else { el.textContent = ''; }

  renderFx();

  const wrap = $('coinRates');
  wrap.replaceChildren();
  for (const key of Object.keys(E.COINS)) {
    const d = E.coinDeal({ price: coinPrice(key), count: 1, coinKey: key, geram24: r.geram24 });
    const cls = d.bubbleEach > 0 ? 'bubble-pos' : 'bubble-neg';
    const autoCoin = useLive() && key === 'emami' && LIVE.coinEmami != null;
    const source = autoCoin ? rateCaption({ src: LIVE.src, at: LIVE.coinAt }) : 'قیمت دستی / ذخیره‌شده';
    wrap.insertAdjacentHTML('beforeend', `
      <div class="rate-row">
        <span class="lbl">${d.title}<small class="${cls}">حباب: ${fmt(Math.abs(d.bubbleEach))} تومان (${fmt2(d.bubblePct)}٪)</small><small class="rate-meta">${source}</small></span>
        <span class="val">${tomans(coinPrice(key))}</span>
      </div>`);
  }

  const pw = $('parsianRates');
  pw.innerHTML = E.PERSIAN_SOTS.map(sot => `
    <div class="rate-row">
      <span class="lbl">${fa(sot)} سوت <small>${fmt2(E.convertUnits({ value: sot, from: 'sot', to: 'gram' }))} گرم ۱۸ عیار</small><small class="rate-meta">محاسبه‌شده از گرم ۱۸ · بدون کارمزد بازار</small></span>
      <span class="val">${tomans(E.parsianPrice(r.geram18, sot))}</span>
    </div>`).join('');
  renderStatus();
}

/* ---------- تب خرید ---------- */
function readBuy() {
  return { w: readNumber('b-weight', 0, 1e7), unit: $('b-unit').value, karat: +$('b-karat').value,
    ojratPct: readNumber('b-ojrat', 0, 100), soodPct: readNumber('b-sood', 0, 100), taxPct: readNumber('b-tax', 0, 100) };
}

function renderBuy() {
  const p = readBuy();
  const r = rates();
  const res = $('buy-result');
  const invalid = Object.values(p).some(v => v === null);
  if (invalid) showError(res, 'وزن و درصدها را معتبر وارد کنید؛ درصدها بین ۰ تا ۱۰۰ باشند.');
  else if (p.w > 0) {
    const weight = E.convertUnits({ value: p.w, from: p.unit, to: 'gram' });
    const b = E.buyGold({ weight, karat: p.karat, geram24: r.geram24,
      ojratPct: p.ojratPct, soodPct: p.soodPct, taxPct: p.taxPct });
    res.hidden = false;
    res.innerHTML = `
      <div class="line dim"><span>نرخ هر گرم ${fa(p.karat)} عیار</span><span>${fmt(b.perGram)}</span></div>
      <div class="line"><span>ارزش طلا (${fa(fmt2(weight))} گرم)</span><span>${fmt(b.base)}</span></div>
      <div class="line"><span>اجرت ساخت</span><span>${fmt(b.ojrat)}</span></div>
      <div class="line"><span>سود فروشنده</span><span>${fmt(b.sood)}</span></div>
      <div class="line"><span>مالیات ارزش افزوده</span><span>${fmt(b.tax)}</span></div>
      <div class="line dim"><span>هر گرم تمام‌شده</span><span>${fmt(b.perGramTotal)}</span></div>
      <div class="line total"><span>مبلغ قابل پرداخت</span><span>${fmt(b.total)} تومان</span></div>`;
  } else res.hidden = true;

  const budget = readNumber('b-budget', 0, 1e15);
  const bres = $('budget-result');
  if (invalid || budget === null) showError(bres, 'بودجه و درصدهای خرید باید معتبر باشند.');
  else if (budget > 0) {
    const g = E.gramsForBudget({ budget, karat: p.karat, geram24: r.geram24,
      ojratPct: p.ojratPct, soodPct: p.soodPct, taxPct: p.taxPct });
    bres.hidden = false;
    bres.innerHTML = `
      <div class="line total"><span>تقریباً می‌خرید</span><span>${gramText(g.grams)} ${fa(p.karat)} عیار</span></div>
      <div class="line dim"><span>هر گرم تمام‌شده</span><span>${fmt(g.perGramTotal)}</span></div>`;
  } else bres.hidden = true;
}

/* ---------- تب فروش ---------- */
function renderSell() {
  const w = readNumber('s-weight', 0, 1e7);
  const karat = +$('s-karat').value;
  const fee = readNumber('s-fee', 0, 100);
  const res = $('sell-result');
  if (w === null || fee === null) { showError(res, 'وزن و کارمزد را معتبر وارد کنید؛ کارمزد بین ۰ تا ۱۰۰ درصد باشد.'); }
  else if (w > 0) {
    const r = rates();
    const s = E.sellGold({ weight: w, karat, geram24: r.geram24, abshodeRate: r.abshode, feePct: fee });
    res.hidden = false;
    res.innerHTML = `
      <div class="line"><span>ارزش ذاتی طلا</span><span>${fmt(s.value)}</span></div>
      <div class="line neg"><span>اجرت صرافی (${fa(fmt2(fee))}٪)</span><span>${fmt(s.fee)}</span></div>
      <div class="line dim"><span>هر گرم خالص دریافتی</span><span>${fmt(s.netPerGram)}</span></div>
      <div class="line total"><span>پول دست شما</span><span>${fmt(s.net)} تومان</span></div>`;
  } else res.hidden = true;
}

/* ---------- تب سکه ---------- */
// دو مرحله‌ای: گروه (بانک مرکزی / پارسیان) و سپس نوع سکه؛ هر دو با دکمه، بدون منوی بازشو
let coinGroup = 'cbi', coinKey = 'emami';
function coinSource() { return coinGroup === 'par' ? E.PARSIAN : E.COINS; }
function initCoinType() {
  const src = coinSource();
  if (!src[coinKey]) coinKey = Object.keys(src)[0];
  $('c-group').querySelectorAll('.opt').forEach(b => {
    const on = b.dataset.v === coinGroup;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  });
  $('c-type').innerHTML = Object.keys(src)
    .map(k => `<button type="button" class="opt${k === coinKey ? ' on' : ''}" data-k="${k}" aria-pressed="${k === coinKey}">${src[k].title}</button>`).join('');
}
// قیمت پیش‌فرض: امامی و بقیه از تنظیمات؛ پارسیان از گرم ۱۸ عیار
function defaultCoinPrice(key) {
  if (key[0] === 'p' && E.PARSIAN[key]) {
    return Math.round(E.parsianPrice(rates().geram18, parseInt(key.slice(1), 10)));
  }
  return coinPrice(key) || '';
}
function renderCoin() {
  const key = coinKey;
  if (!$('c-price').value) setInput('c-price', defaultCoinPrice(key));
  const price = readNumber('c-price', 0, 1e12);
  const count = readNumber('c-count', 0, 1e6);
  const validCount = Number.isInteger(count) && count >= 1;
  $('c-count').setAttribute('aria-invalid', String(!validCount));
  const res = $('coin-result');
  if (price === null || !validCount) { showError(res, 'قیمت و تعداد را معتبر وارد کنید؛ تعداد باید عدد صحیح و حداقل یک باشد.'); }
  else if (price > 0) {
    const d = E.coinDeal({ price, count, coinKey: key, geram24: rates().geram24 });
    const bubble = Math.round(d.bubbleEach) || 0; // بدون «−۰» (صفر منفی)
    const bubblePct = Math.round(d.bubblePct * 100) / 100 || 0;
    const cls = bubble > 0 ? 'neg' : bubble < 0 ? 'pos' : 'dim';
    res.hidden = false;
    res.innerHTML = `
      <div class="line"><span>ارزش ذاتی هر سکه</span><span>${fmt(d.intrinsicEach)}</span></div>
      <div class="line ${cls}"><span>حباب هر سکه (${fmt2(bubblePct)}٪)</span><span>${fmt(bubble)}</span></div>
      <div class="line dim"><span>ارزش ذاتی ${fa(count)} سکه</span><span>${fmt(d.intrinsic)}</span></div>
      <div class="line total"><span>مبلغ کل خرید</span><span>${fmt(d.total)} تومان</span></div>
      <div class="hint">حباب مثبت یعنی بازار بیشتر از طلای داخل سکه قیمت می‌دهد — برای خرید موقعیت‌دار به این عدد دقت کنید.</div>`;
  } else res.hidden = true;
}

/* ---------- تب تنظیمات ---------- */
function applyCalculationDefaults() {
  for (const [id, value] of Object.entries({ 'b-ojrat': S.ojrat, 'b-sood': S.sood, 'b-tax': S.tax, 's-fee': S.fee })) setInput(id, value);
}
function connectLabels() {
  document.querySelectorAll('.field label').forEach(label => {
    const input = label.parentElement.querySelector('input, select');
    if (input && input.id) label.htmlFor = input.id;
  });
}
function initSettings() {
  for (const k of ['mazaneh', 'abshode', 'ojrat', 'sood', 'tax', 'fee']) setInput('set-' + k, S[k]);
  initMode();
  $('set-coins').innerHTML = Object.keys(E.COINS).map(k => `
    <div class="field"><label for="set-coin-${k}">${E.COINS[k].title}</label>
      <input type="text" id="set-coin-${k}" inputmode="decimal"></div>`).join('');
  for (const k of Object.keys(E.COINS)) setInput('set-coin-' + k, S.coins[k]);
  applyCalculationDefaults();
  connectLabels();
}
function initMode() {
  document.querySelectorAll('#set-mode .opt').forEach(b => {
    const on = (b.dataset.v === 'auto') === S.auto;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  });
}
function collectSettings() {
  const next = structuredClone(S);
  const read = (id, min, max, current) => {
    const el = $(id), raw = el.value.trim();
    if (!raw) { el.removeAttribute('aria-invalid'); return current; }
    const n = Number(unfa(raw));
    const valid = Number.isFinite(n) && n >= min && n <= max;
    el.setAttribute('aria-invalid', String(!valid));
    return valid ? n : null;
  };
  next.mazaneh = read('set-mazaneh', 1, 1e12, S.mazaneh);
  next.abshode = read('set-abshode', 1, 1e11, S.abshode);
  for (const k of ['ojrat', 'sood', 'tax', 'fee']) next[k] = read('set-' + k, 0, 100, S[k]);
  for (const k of Object.keys(E.COINS)) next.coins[k] = read('set-coin-' + k, 1, 1e12, S.coins[k]);
  const values = [next.mazaneh, next.abshode, next.ojrat, next.sood, next.tax, next.fee, ...Object.values(next.coins)];
  if (values.some(v => v === null)) return false;
  S = next;
  return true;
}
$('saveBtn').addEventListener('click', () => {
  const oldCoinDefault = defaultCoinPrice(coinKey);
  const valid = collectSettings();
  const saved = valid && saveSettings(S);
  if (valid) {
    if (Number(unfa($('c-price').value)) === oldCoinDefault) setInput('c-price', defaultCoinPrice(coinKey));
    applyCalculationDefaults();
    initCoinType();
    renderAll();
    connectLabels();
  }
  $('saveBtn').textContent = !valid ? '⚠️ اعداد را بررسی کنید' : saved ? '✅ ذخیره شد' : '⚠️ ذخیره ممکن نبود';
  setTimeout(() => { $('saveBtn').textContent = '💾 ذخیره تنظیمات'; }, 2500);
});
$('set-mode').addEventListener('click', e => {
  const b = e.target.closest('.opt'); if (!b) return;
  S.auto = b.dataset.v === 'auto';
  saveSettings(S);
  initMode();
  refreshLive();
});
$('refreshBtn').addEventListener('click', () => { lastLiveAttempt = 0; refreshLive(); });
$('resetBtn').addEventListener('click', () => {
  S = structuredClone(DEFAULTS);
  LIVE = null; liveError = '';
  storageRemove(LS_LIVE);
  saveSettings(S);
  coinGroup = 'cbi'; coinKey = 'emami';
  setInput('c-price', ''); setInput('c-count', 1);
  initSettings();
  initCoinType();
  renderAll();
  refreshLive();
});

/* ---------- اتصال رویدادها ---------- */
// رویداد نمایندگی‌شده، فیلدهای دینامیک تنظیمات را هم پس از بازنشانی پوشش می‌دهد.
document.addEventListener('input', e => {
  if (e.target.matches('.app input[inputmode="decimal"], .app input[inputmode="numeric"]')) groupNumericInput(e.target);
});
['b-weight', 'b-unit', 'b-karat', 'b-ojrat', 'b-sood', 'b-tax', 'b-budget']
  .forEach(id => $(id).addEventListener('input', renderBuy));
['s-weight', 's-karat', 's-fee'].forEach(id => $(id).addEventListener('input', renderSell));
$('c-count').addEventListener('input', renderCoin);
$('c-group').addEventListener('click', e => {
  const b = e.target.closest('.opt'); if (!b) return;
  coinGroup = b.dataset.v; coinKey = '';
  initCoinType(); setInput('c-price', defaultCoinPrice(coinKey)); renderCoin();
});
$('c-type').addEventListener('click', e => {
  const b = e.target.closest('.opt'); if (!b) return;
  coinKey = b.dataset.k; initCoinType(); setInput('c-price', defaultCoinPrice(coinKey)); renderCoin();
});
$('c-price').addEventListener('input', renderCoin);

function renderAll() {
  renderRates(); renderBuy(); renderSell(); renderCoin();
}

/* ---------- شروع ---------- */
for (const id of ['c-group', 'c-type']) $(id).setAttribute('role', 'group');
$('c-group').setAttribute('aria-label', 'گروه سکه');
$('c-type').setAttribute('aria-label', 'نوع سکه');
$('set-mode').setAttribute('role', 'group');
$('set-mode').setAttribute('aria-label', 'منبع نرخ');
for (const id of ['buy-result', 'budget-result', 'sell-result', 'coin-result', 'badge', 'saveBtn']) {
  $(id).setAttribute('aria-live', 'polite'); $(id).setAttribute('aria-atomic', 'true');
}
initCoinType();
initSettings();
document.querySelectorAll('.app input[inputmode="decimal"], .app input[inputmode="numeric"]').forEach(groupNumericInput);
renderAll();
refreshLive();
setInterval(refreshLive, LIVE_EVERY_MS);
setInterval(refreshUsdt, USDT_EVERY_MS);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (Date.now() - lastLiveAttempt >= LIVE_EVERY_MS) refreshLive();
    refreshUsdt();
  }
});

// ثبت Service Worker برای حالت آفلاین (فقط روی http/https)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
