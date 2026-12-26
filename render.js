/* رندر کارت‌ها، تب خرید و تب فروش */
import { state, LIVE_ERROR_INVALID, LIVE_ERROR_NETWORK, LIVE_ERROR_STORAGE, LS_PREV } from './config.js';
import { $, validNumber } from './util.js';
import { fa, fmt, fmt2, tomans, gramText, timeFa } from './format.js';
import { readNumber, showError } from './input.js';
import { storageGet } from './storage.js';
import { rates, useLive, rateCaption, manualRateCaption, goldRateCaption,
  coinWarning, coinPrice, primaryCoin } from './rates.js';
import { renderCoin } from './coin.js';
import { renderPortfolio } from './portfolio.js';
import { renderAnalytics } from './analytics.js';

const E = window.GoldEngine;
// مبالغ محاسبه‌شده در تب‌های خرید و فروش تا هزار تومان گرد می‌شوند (سه رقم آخر نمایش داده نمی‌شود).
const fmtT = n => fmt(E.roundMoneyDisplay(n));

// وضعیت بارگذاری/آفلاین/خطا در ناحیه مستقل با role=status (دسترس‌پذیر و خوانا)
export function renderConnectivity() {
  const el = $('net-state');
  if (!el) return;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const loading = !!state.S.auto && (state.liveBusy || document.body.classList.contains('loading'));
  let text = '', kind = '';
  if (offline) {
    text = 'اتصال اینترنت قطع است؛ نرخ‌های ذخیره‌شده یا دستی نمایش داده می‌شوند و با برگشت اتصال به‌روزرسانی انجام می‌شود.';
    kind = 'err';
  } else if (loading) {
    text = 'در حال دریافت نرخ‌ها…';
    kind = 'loading';
  } else if (state.S.auto && state.liveError === LIVE_ERROR_NETWORK) {
    text = 'دریافت نرخ ممکن نشد؛ نرخ قبلی نمایش داده می‌شود و دوباره تلاش می‌شود.';
    kind = 'err';
  } else if (state.S.auto && state.liveError === LIVE_ERROR_INVALID) {
    text = 'نرخ دریافتی معتبر نبود؛ نرخ قبلی یا دستی نمایش داده می‌شود.';
    kind = 'warn';
  } else if (state.S.auto && state.liveError === LIVE_ERROR_STORAGE) {
    text = 'ذخیره نرخ در حافظه مرورگر ممکن نشد؛ نرخ‌ها تا بستن برنامه می‌مانند.';
    kind = 'warn';
  }
  el.hidden = !text;
  el.textContent = text;
  el.className = 'state-banner' + (kind ? ' ' + kind : '');
  const main = $('main');
  if (main) main.setAttribute('aria-busy', String(loading));
}

// نشان کوتاه زمان طلا؛ زمان هر ردیف داخل خود ردیف نمایش داده می‌شود.
export function renderStatus(extra) {
  const { S, LIVE, liveError } = state;
  const b = $('badge');
  let text, title = '';
  const stale = LIVE && Date.now() - LIVE.at > 2 * 60 * 60 * 1000;
  if (extra) text = `بروزرسانی: ${extra}`;
  else if (!S.auto) text = 'بروزرسانی: دستی';
  else if (LIVE) {
    const day = (ms) => new Date(ms).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' });
    const dp = day(LIVE.at) === day(Date.now()) ? '' : new Date(LIVE.at).toLocaleDateString('fa-IR', { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }) + ' · ';
    text = `بروزرسانی: ${dp}${timeFa(LIVE.at)}${stale ? ' (قدیمی)' : ''}`;
  }
  else text = 'بروزرسانی: —';
  if (liveError && S.auto && !extra) {
    if (liveError === LIVE_ERROR_INVALID) text = LIVE ? 'بروزرسانی: نامعتبر · نرخ قبلی' : 'بروزرسانی: نامعتبر · دستی';
    else if (liveError === LIVE_ERROR_NETWORK) text = LIVE ? 'بروزرسانی: قطع · نرخ قبلی' : 'بروزرسانی: قطع · دستی';
    else text = 'بروزرسانی: ذخیره نشد';
    b.classList.add('err'); title = liveError;
  } else b.classList.remove('err');
  b.classList.toggle('stale', !!stale && S.auto);
  b.textContent = text;
  b.title = [title, state.storageWarning ? 'حافظه مرورگر در دسترس نیست' : ''].filter(Boolean).join(' — ');
  renderConnectivity();
}

// ارز: زمان به‌روزرسانی یک بار بالای کارت می‌آید؛ زیر هر ردیف فقط اطلاعات همان ارز است.
export function renderFx() {
  const fx = useLive() ? state.LIVE.fx : null;
  $('fxCard').hidden = !fx;
  if (!fx) return;
  const rows = [['دلار آمریکا', 'usd'], ['تتر (USDT)', 'usdt'], ['یورو', 'eur'], ['پوند انگلیس', 'gbp'], ['درهم امارات', 'aed']]
    .filter(([, key]) => fx[key] != null || key === 'usd' || key === 'usdt');
  let latest = null;
  for (const [, key] of rows) {
    const at = state.LIVE.fxMeta && state.LIVE.fxMeta[key] && state.LIVE.fxMeta[key].at;
    if (validNumber(at, 1e11, 1e14) != null && (latest == null || at > latest)) latest = at;
  }
  $('fx-meta').textContent = latest != null ? rateCaption({ at: latest }) : '';
  $('fxRates').replaceChildren();
  for (const [label, key] of rows) {
    const row = document.createElement('div'); row.className = 'rate-row';
    const lbl = document.createElement('span'); lbl.className = 'lbl'; lbl.textContent = label;
    // ستون خرید دلار (اگر نرخ دلار از فایل نرخ اصلی آمده باشد)
    if (key === 'usd' && state.LIVE.fxMeta[key] && state.LIVE.fxMeta[key].src === 'primary' && state.LIVE.bbUsdBuy != null) {
      const meta = document.createElement('small'); meta.textContent = `خرید ${fmt(state.LIVE.bbUsdBuy)}`;
      lbl.append(meta);
    }
    const val = document.createElement('span'); val.className = 'val'; val.innerHTML = fx[key] != null ? tomans(fx[key]) : '—';
    row.append(lbl, val); $('fxRates').append(row);
  }
}

// تغییر عدد با رنگ سبز یا قرمز کوتاه؛ فقط وقتی مقدار واقعاً عوض شده باشد.
export function setPrice(id, value) {
  const el = $(id);
  const prev = el.dataset.value ? Number(el.dataset.value) : null;
  el.innerHTML = tomans(value);
  el.dataset.value = String(value);
  if (prev == null || prev === value || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.classList.remove('flash-up', 'flash-down');
  void el.offsetWidth; // ریست انیمیشن
  el.classList.add(value > prev ? 'flash-up' : 'flash-down');
}
// کارت قهرمان: گرم ۱۸ و تغییر نسبت به نرخ قبلی
export function renderHero(r) {
  setPrice('hero-price', r.geram18);
  $('hero-label').textContent = 'گرم ۱۸ عیار';
  $('hero-meta').textContent = useLive() ? rateCaption({ src: state.LIVE.src, at: state.LIVE.at }) : manualRateCaption('نرخ دستی', state.S.geram18At);
  let prev = null;
  try { prev = JSON.parse(storageGet(LS_PREV) || 'null'); } catch (e) { prev = null; }
  const ok = useLive() && prev && validNumber(prev.geram18, 1e6, 1e9);
  const delta = ok ? r.geram18 - prev.geram18 : 0;
  const chg = $('hero-change');
  if (!ok) { chg.textContent = ''; chg.className = 'hero-change'; return; }
  if (delta === 0) { chg.textContent = 'تغییری با نرخ قبلی نداشته'; chg.className = 'hero-change'; return; }
  const pct = Math.abs(delta) / prev.geram18 * 100;
  chg.textContent = (delta > 0 ? '▲ ' : '▼ ') + fmt(Math.abs(delta)) + ' تومان (' + fmt2(pct) + '٪)';
  chg.className = 'hero-change ' + (delta > 0 ? 'pos' : 'neg');
}

export function renderRates() {
  const r = rates();
  const cw = coinWarning();
  $('coin-warning').textContent = cw; $('coin-warning').hidden = !cw;
  renderHero(r);

  // مظنه مستقیم از فایل نرخ (منبع) می‌آید، نه محاسبه از گرم ۱۸
  const mz = useLive() && state.LIVE && state.LIVE.mithqal > 0 ? state.LIVE.mithqal : null;
  $('mithqalCard').hidden = mz == null;
  if (mz != null) {
    setPrice('mithqal-price', mz);
    $('mithqal-meta').textContent = rateCaption({ src: state.LIVE.src, at: state.LIVE.at });
  }

  renderFx();

  let coinAt = null;
  if (useLive()) {
    if (state.LIVE.bbCoins && state.LIVE.bbCoins.at) coinAt = state.LIVE.bbCoins.at;
    else if (state.LIVE.coinAt) coinAt = state.LIVE.coinAt;
  }
  $('coin-meta').textContent = coinAt != null ? rateCaption({ at: coinAt }) : 'قیمت دستی';
  const wrap = $('coinRates');
  wrap.replaceChildren();
  for (const key of Object.keys(E.COINS)) {
    const d = E.coinDeal({ price: coinPrice(key), count: 1, coinKey: key, geram18: r.geram18 });
    const bb = primaryCoin(key);
    const sub = bb && bb.buy != null ? `<small>خرید ${fmt(bb.buy)}</small>` : '';
    wrap.insertAdjacentHTML('beforeend', `
      <div class="rate-row">
        <span class="lbl">${d.title}${sub}</span>
        <span class="val">${tomans(coinPrice(key))}</span>
      </div>`);
  }

  $('parsian-meta').textContent = useLive() ? rateCaption({ src: state.LIVE.src, at: state.LIVE.at })
    : manualRateCaption('نرخ دستی', state.S.geram18At);
  const pw = $('parsianRates');
  pw.innerHTML = E.PERSIAN_SOTS.map(sot => `
    <div class="rate-row">
      <span class="lbl">${fa(sot)} سوت <small>${fmt2(E.convertUnits({ value: sot, from: 'sot', to: 'gram' }))} گرم ۱۸ عیار</small></span>
      <span class="val">${tomans(E.parsianPrice(r.geram18, sot))}</span>
    </div>`).join('');
  renderStatus();
}

/* ---------- تب خرید ---------- */
export function readBuy() {
  return { w: readNumber('b-weight', 0, 1e7), unit: $('b-unit').value,
    ojratPct: readNumber('b-ojrat', 0, 100, true), soodPct: readNumber('b-sood', 0, 100, true), taxPct: readNumber('b-tax', 0, 100, true) };
}

export function renderBuy() {
  const p = readBuy();
  const r = rates();
  const res = $('buy-result');
  $('b-rate-note').textContent = `مبنای محاسبه: هر گرم ۱۸ عیار ${fmtT(r.geram18)} تومان بدون اجرت · ${goldRateCaption()}`;
  const invalid = Object.values(p).some(v => v === null);
  if (invalid) showError(res, 'وزن را درست وارد کنید و درصدها بین ۰ تا ۱۰۰ باشند.');
  else if (p.w > 0) {
    const weight = E.convertUnits({ value: p.w, from: p.unit, to: 'gram' });
    const b = E.madeGold({ weight, geram18: r.geram18,
      ojratPct: p.ojratPct, soodPct: p.soodPct, taxPct: p.taxPct });
    if (!b.valid) showError(res, b.error);
    else {
      res.hidden = false;
      res.innerHTML = `
        <div class="line dim"><span>نرخ هر گرم ۱۸ عیار</span><span>${fmtT(b.perGram)}</span></div>
        <div class="line"><span>ارزش طلا (${fa(fmt2(weight))} گرم)</span><span>${fmtT(b.base)}</span></div>
        <div class="line"><span>اجرت ساخت</span><span>${fmtT(b.ojrat)}</span></div>
        <div class="line"><span>سود فروشنده</span><span>${fmtT(b.sood)}</span></div>
        <div class="line"><span>مالیات ارزش افزوده</span><span>${fmtT(b.tax)}</span></div>
        <div class="line dim"><span>هر گرم تمام‌شده</span><span>${fmtT(b.perGramTotal)}</span></div>
        <div class="line total"><span>مبلغ قابل پرداخت</span><span>${fmtT(b.total)} تومان</span></div>`;
    }
  } else res.hidden = true;

  const budget = readNumber('b-budget', 0, 1e15);
  const bres = $('budget-result');
  if (invalid || budget === null) showError(bres, 'بودجه را درست وارد کنید و درصدهای خرید هم باید درست باشند.');
  else if (budget > 0) {
    const g = E.gramsForBudget({ budget, geram18: r.geram18,
      ojratPct: p.ojratPct, soodPct: p.soodPct, taxPct: p.taxPct });
    bres.hidden = false;
    bres.innerHTML = `
      <div class="line total"><span>این‌قدر می‌خرید</span><span>${gramText(g.grams)} ۱۸ عیار</span></div>
      <div class="line dim"><span>هر گرم تمام‌شده</span><span>${fmtT(g.perGramTotal)}</span></div>`;
  } else bres.hidden = true;
}

/* ---------- تب فروش ---------- */
export function renderSell() {
  const r = rates();
  $('s-rate-note').textContent = `مبنای فروش: هر گرم ۱۸ عیار ${fmtT(r.geram18)} تومان · ${goldRateCaption()}`;
  const w = readNumber('s-weight', 0, 1e7);
  const fee = readNumber('s-fee', 0, 100, true);
  const res = $('sell-result');
  if (w === null || fee === null) { showError(res, 'وزن را درست وارد کنید و کارمزد بین ۰ تا ۱۰۰ باشد.'); }
  else if (w > 0) {
    const s = E.sellGold({ weight: w, geram18: r.geram18, feePct: fee });
    res.hidden = false;
    res.innerHTML = `
      <div class="line dim"><span>ارزش طلای ${fa(fmt2(w))} گرم ۱۸ عیار</span><span>${fmtT(r.geram18)} هر گرم</span></div>
      <div class="line"><span>ارزش کل</span><span>${fmtT(s.value)}</span></div>
      <div class="line neg"><span>اجرت صرافی (${fa(fmt2(fee))}٪)</span><span>${fmtT(s.fee)}</span></div>
      <div class="line dim"><span>هر گرم خالص دریافتی</span><span>${fmtT(s.netPerGram)}</span></div>
      <div class="line total"><span>مبلغ دریافتی</span><span>${fmtT(s.net)} تومان</span></div>`;
  } else res.hidden = true;
}

/* ---------- طلای دست دوم ---------- */
export function renderUsed() {
  const r = rates();
  const w = readNumber('u-weight', 0, 1e7);
  const discount = readNumber('u-discount', 0, 100);
  const res = $('used-result');
  if (w === null || discount === null) showError(res, 'وزن را درست وارد کنید و کسری بین ۰ تا ۱۰۰ باشد.');
  else if (w > 0) {
    const u = E.usedGold({ weight: w, geram18: r.geram18, discountPct: discount });
    if (!u.valid) showError(res, u.error);
    else {
      res.hidden = false;
      res.innerHTML = `
        <div class="line dim"><span>ارزش طلای ${fa(fmt2(w))} گرم ۱۸ عیار</span><span>${fmtT(u.base)}</span></div>
        <div class="line neg"><span>کسری (${fa(fmt2(discount))}٪)</span><span>${fmtT(u.discount)}</span></div>
        <div class="line dim"><span>هر گرم تمام‌شده</span><span>${fmtT(u.perGramTotal)}</span></div>
        <div class="line total"><span>مبلغ قابل پرداخت</span><span>${fmtT(u.total)} تومان</span></div>`;
    }
  } else res.hidden = true;
}

/* ---------- تعویض طلا ---------- */
export function renderExchange() {
  const r = rates();
  const oldW = readNumber('x-old-weight', 0, 1e7);
  const newW = readNumber('x-new-weight', 0, 1e7);
  const oldFee = readNumber('x-old-fee', 0, 100);
  const res = $('exchange-result');
  if (oldW === null || newW === null || oldFee === null) showError(res, 'وزن‌ها را درست وارد کنید و کسری بین ۰ تا ۱۰۰ باشد.');
  else if (oldW > 0 || newW > 0) {
    const x = E.exchangeGold({ oldWeight: oldW, newWeight: newW, geram18: r.geram18,
      ojratPct: state.S.ojrat, soodPct: state.S.sood, taxPct: state.S.tax, oldFeePct: oldFee });
    if (!x.valid) showError(res, x.error);
    else {
      const finalRow = x.difference >= 0
        ? `<div class="line total"><span>مبلغ قابل پرداخت</span><span>${fmtT(x.payable)} تومان</span></div>`
        : `<div class="line total pos"><span>مبلغ برگشتی به شما</span><span>${fmtT(x.refundable)} تومان</span></div>`;
      res.hidden = false;
      res.innerHTML = `
        <div class="line"><span>ارزش طلای قدیم (${fa(fmt2(oldW))} گرم)</span><span>${fmtT(x.oldValue)}</span></div>
        <div class="line neg"><span>کسری طلای قدیم (${fa(fmt2(oldFee))}٪)</span><span>${fmtT(x.oldFee)}</span></div>
        <div class="line dim"><span>اعتبار طلای قدیم</span><span>${fmtT(x.oldCredit)}</span></div>
        <div class="line"><span>ارزش طلای جدید (${fa(fmt2(newW))} گرم)</span><span>${fmtT(x.newBase)}</span></div>
        <div class="line"><span>اجرت ساخت</span><span>${fmtT(x.newOjrat)}</span></div>
        <div class="line"><span>سود فروشنده</span><span>${fmtT(x.newSood)}</span></div>
        <div class="line"><span>مالیات ارزش افزوده</span><span>${fmtT(x.newTax)}</span></div>
        <div class="line dim"><span>هزینه کامل طلای جدید</span><span>${fmtT(x.newTotal)}</span></div>
        ${finalRow}`;
    }
  } else res.hidden = true;
}

/* ---------- طلای آب‌شده ---------- */
export function renderMelted() {
  const r = rates();
  const w = readNumber('m-weight', 0, 1e7);
  const fee = readNumber('m-fee', 0, 100);
  const res = $('melted-result');
  if (w === null || fee === null) showError(res, 'وزن را درست وارد کنید و کسری بین ۰ تا ۱۰۰ باشد.');
  else if (w > 0) {
    const m = E.meltedGold({ weight: w, geram18: r.geram18, feePct: fee });
    if (!m.valid) showError(res, m.error);
    else {
      res.hidden = false;
      res.innerHTML = `
        <div class="line"><span>ارزش طلای ${fa(fmt2(w))} گرم ۱۸ عیار</span><span>${fmtT(m.value)}</span></div>
        <div class="line neg"><span>کسری آب‌شدن (${fa(fmt2(fee))}٪)</span><span>${fmtT(m.fee)}</span></div>
        <div class="line dim"><span>هر گرم خالص دریافتی</span><span>${fmtT(m.perGramTotal)}</span></div>
        <div class="line total"><span>مبلغ دریافتی</span><span>${fmtT(m.net)} تومان</span></div>`;
    }
  } else res.hidden = true;
}

export function renderAll() {
  renderRates(); renderBuy(); renderSell(); renderUsed(); renderExchange(); renderMelted(); renderCoin(); renderPortfolio(); renderAnalytics();
}
