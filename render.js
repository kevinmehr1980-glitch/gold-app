/* رندر کارت‌ها، تب خرید و تب فروش */
import { state, LIVE_ERROR_INVALID, LIVE_ERROR_NETWORK, LS_PREV } from './config.js';
import { $, validNumber } from './util.js';
import { fa, fmt, fmt2, tomans, gramText, timeFa } from './format.js';
import { readNumber, showError } from './input.js';
import { storageGet } from './storage.js';
import { rates, useLive, rateCaption, manualRateCaption, goldRateCaption,
  coinWarning, coinPrice, primaryCoin } from './rates.js';
import { renderCoin } from './coin.js';

const E = window.GoldEngine;

// نشان کوتاه زمان طلا؛ زمان هر ردیف داخل خود ردیف نمایش داده می‌شود.
export function renderStatus(extra) {
  const { S, LIVE, liveError } = state;
  const b = $('badge');
  let text, title = '';
  const stale = LIVE && Date.now() - LIVE.at > 2 * 60 * 60 * 1000;
  if (extra) text = extra;
  else if (!S.auto) text = 'دستی';
  else if (LIVE) {
    const day = (ms) => new Date(ms).toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' });
    const dp = day(LIVE.at) === day(Date.now()) ? '' : new Date(LIVE.at).toLocaleDateString('fa-IR', { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }) + ' · ';
    text = `طلا${stale ? ' (قدیمی)' : ''}: ${dp}${timeFa(LIVE.at)}`;
  }
  else text = 'هنوز نرخی نرسیده · دستی';
  if (liveError && S.auto && !extra) {
    if (liveError === LIVE_ERROR_INVALID) text = LIVE ? 'نرخ تازه منطقی نبود · نرخ قبلی' : 'نرخ تازه منطقی نبود · نرخ دستی';
    else if (liveError === LIVE_ERROR_NETWORK) text = LIVE ? 'نرخ تازه نیامد · نرخ قبلی' : 'نرخ تازه نیامد · نرخ دستی';
    else text = 'نرخ رسید اما ذخیره نشد';
    b.classList.add('err'); title = liveError;
  } else b.classList.remove('err');
  b.classList.toggle('stale', !!stale && S.auto);
  b.textContent = text;
  b.title = [title, state.storageWarning ? 'حافظه مرورگر در دسترس نیست' : ''].filter(Boolean).join(' — ');
}

// ارز: قیمت و زمان هر ردیف مستقل نمایش داده می‌شود.
export function renderFx() {
  const fx = useLive() ? state.LIVE.fx : null;
  $('fxCard').hidden = !fx;
  if (!fx) return;
  const rows = [['دلار آمریکا', 'usd'], ['تتر (USDT)', 'usdt'], ['یورو', 'eur'], ['پوند انگلیس', 'gbp'], ['درهم امارات', 'aed']]
    .filter(([, key]) => fx[key] != null || key === 'usd' || key === 'usdt');
  $('fxRates').replaceChildren();
  for (const [label, key] of rows) {
    const row = document.createElement('div'); row.className = 'rate-row';
    const lbl = document.createElement('span'); lbl.className = 'lbl'; lbl.textContent = label;
    const meta = document.createElement('small'); meta.className = 'rate-meta'; meta.textContent = rateCaption(state.LIVE.fxMeta[key]);
    // ستون خرید دلار (اگر نرخ دلار از فایل نرخ اصلی آمده باشد)
    if (key === 'usd' && state.LIVE.fxMeta[key] && state.LIVE.fxMeta[key].src === 'primary' && state.LIVE.bbUsdBuy != null)
      meta.textContent += ` · خرید ${fmt(state.LIVE.bbUsdBuy)}`;
    lbl.append(meta);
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

  renderFx();

  const wrap = $('coinRates');
  wrap.replaceChildren();
  for (const key of Object.keys(E.COINS)) {
    const d = E.coinDeal({ price: coinPrice(key), count: 1, coinKey: key, geram18: r.geram18 });
    const bb = primaryCoin(key);
    // مبنای اصلی فایل نرخ است (همه سکه‌ها با فروش/خرید)؛ فقط اگر نبود پشتیبان برای امامی
    const autoCoin = !bb && useLive() && key === 'emami' && state.LIVE.coinEmami != null;
    const source = bb ? rateCaption({ src: 'primary', at: state.LIVE.bbCoins.at })
      : autoCoin ? rateCaption({ src: state.LIVE.src, at: state.LIVE.coinAt })
      : 'قیمت دستی یا ذخیره‌شده';
    wrap.insertAdjacentHTML('beforeend', `
      <div class="rate-row">
        <span class="lbl">${d.title}<small class="rate-meta">${source}${bb && bb.buy != null ? ` · خرید ${fmt(bb.buy)}` : ''}</small></span>
        <span class="val">${tomans(coinPrice(key))}</span>
      </div>`);
  }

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
  $('b-rate-note').textContent = `مبنای محاسبه: هر گرم ۱۸ عیار ${fmt(r.geram18)} تومان بدون اجرت · ${goldRateCaption()}`;
  const invalid = Object.values(p).some(v => v === null);
  if (invalid) showError(res, 'وزن را درست وارد کنید و درصدها بین ۰ تا ۱۰۰ باشند.');
  else if (p.w > 0) {
    const weight = E.convertUnits({ value: p.w, from: p.unit, to: 'gram' });
    const b = E.buyGold({ weight, geram18: r.geram18,
      ojratPct: p.ojratPct, soodPct: p.soodPct, taxPct: p.taxPct });
    res.hidden = false;
    res.innerHTML = `
      <div class="line dim"><span>نرخ هر گرم ۱۸ عیار</span><span>${fmt(b.perGram)}</span></div>
      <div class="line"><span>ارزش طلا (${fa(fmt2(weight))} گرم)</span><span>${fmt(b.base)}</span></div>
      <div class="line"><span>اجرت ساخت</span><span>${fmt(b.ojrat)}</span></div>
      <div class="line"><span>سود فروشنده</span><span>${fmt(b.sood)}</span></div>
      <div class="line"><span>مالیات ارزش افزوده</span><span>${fmt(b.tax)}</span></div>
      <div class="line dim"><span>هر گرم تمام‌شده</span><span>${fmt(b.perGramTotal)}</span></div>
      <div class="line total"><span>مبلغ قابل پرداخت</span><span>${fmt(b.total)} تومان</span></div>`;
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
      <div class="line dim"><span>هر گرم تمام‌شده</span><span>${fmt(g.perGramTotal)}</span></div>`;
  } else bres.hidden = true;
}

/* ---------- تب فروش ---------- */
export function renderSell() {
  const r = rates();
  $('s-rate-note').textContent = `مبنای فروش: هر گرم ۱۸ عیار ${fmt(r.geram18)} تومان · ${goldRateCaption()}`;
  const w = readNumber('s-weight', 0, 1e7);
  const fee = readNumber('s-fee', 0, 100, true);
  const res = $('sell-result');
  if (w === null || fee === null) { showError(res, 'وزن را درست وارد کنید و کارمزد بین ۰ تا ۱۰۰ باشد.'); }
  else if (w > 0) {
    const s = E.sellGold({ weight: w, geram18: r.geram18, feePct: fee });
    res.hidden = false;
    res.innerHTML = `
      <div class="line dim"><span>ارزش طلای ${fa(fmt2(w))} گرم ۱۸ عیار</span><span>${fmt(r.geram18)} هر گرم</span></div>
      <div class="line"><span>ارزش کل</span><span>${fmt(s.value)}</span></div>
      <div class="line neg"><span>اجرت صرافی (${fa(fmt2(fee))}٪)</span><span>${fmt(s.fee)}</span></div>
      <div class="line dim"><span>هر گرم خالص دریافتی</span><span>${fmt(s.netPerGram)}</span></div>
      <div class="line total"><span>مبلغی که دستتان می‌رسد</span><span>${fmt(s.net)} تومان</span></div>`;
  } else res.hidden = true;
}

export function renderAll() {
  renderRates(); renderBuy(); renderSell(); renderCoin();
}
