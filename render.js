/* رندر کارت‌ها، تب خرید و تب فروش */
import { state, LIVE_ERROR_INVALID, LIVE_ERROR_NETWORK, LS_PREV } from './config.js';
import { $, validNumber } from './util.js';
import { fa, fmt, fmt2, tomans, gramText, timeFa, sourceName } from './format.js';
import { readNumber, showError } from './input.js';
import { storageGet } from './storage.js';
import { rates, useLive, rateCaption, manualRateCaption, goldRateCaption, abshodeRateCaption,
  abshodeWarning, mazanehWarning, coinWarning, coinPrice, bonbastCoin, bonbastCoinEmami } from './rates.js';
import { renderCoin } from './coin.js';

const E = window.GoldEngine;

// نشان کوتاه زمان طلا؛ منبع و زمان هر ردیف داخل خود ردیف نمایش داده می‌شود.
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
    title = sourceName(LIVE.src);
  }
  else text = 'در انتظار نرخ · دستی';
  if (liveError && S.auto && !extra) {
    if (liveError === LIVE_ERROR_INVALID) text = LIVE ? 'نرخ نامعتبر · نرخ قبلی' : 'نرخ نامعتبر · نرخ دستی';
    else if (liveError === LIVE_ERROR_NETWORK) text = LIVE ? 'خطای دریافت · نرخ قبلی' : 'خطای دریافت · نرخ دستی';
    else text = 'دریافت شد · ذخیره نشد';
    b.classList.add('err'); title = liveError;
  } else b.classList.remove('err');
  b.classList.toggle('stale', !!stale && S.auto);
  b.textContent = text;
  b.title = [title, state.storageWarning ? 'حافظه مرورگر در دسترس نیست' : ''].filter(Boolean).join(' — ');
}

// ارز: قیمت، منبع و زمان هر ردیف مستقل نمایش داده می‌شود.
export function renderFx() {
  const fx = useLive() ? state.LIVE.fx : null;
  $('fxCard').hidden = !fx;
  if (!fx) return;
  const rows = [['دلار آمریکا', 'usd'], ['تتر (USDT)', 'usdt'], ['یورو', 'eur'], ['درهم امارات', 'aed']];
  $('fxRates').replaceChildren();
  for (const [label, key] of rows) {
    const row = document.createElement('div'); row.className = 'rate-row';
    const lbl = document.createElement('span'); lbl.className = 'lbl'; lbl.textContent = label;
    const meta = document.createElement('small'); meta.className = 'rate-meta'; meta.textContent = rateCaption(state.LIVE.fxMeta[key]);
    // ستون خرید دلار bonbast (اگر نرخ دلار از bonbast آمده باشد)
    if (key === 'usd' && state.LIVE.fxMeta[key] && state.LIVE.fxMeta[key].src === 'bonbast' && state.LIVE.bbUsdBuy != null)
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
  $('hero-label').textContent = useLive() ? 'گرم ۱۸ عیار' : 'گرم ۱۸ عیار (دستی)';
  $('hero-meta').textContent = useLive() ? rateCaption({ src: state.LIVE.src, at: state.LIVE.at }) : 'محاسبه‌شده از مظنه دستی';
  let prev = null;
  try { prev = JSON.parse(storageGet(LS_PREV) || 'null'); } catch (e) { prev = null; }
  const ok = useLive() && prev && validNumber(prev.geram18, 1e6, 1e9);
  const delta = ok ? r.geram18 - prev.geram18 : 0;
  const chg = $('hero-change');
  if (!ok) { chg.textContent = ''; chg.className = 'hero-change'; return; }
  if (delta === 0) { chg.textContent = 'بدون تغییر نسبت به نرخ قبلی'; chg.className = 'hero-change'; return; }
  const pct = Math.abs(delta) / prev.geram18 * 100;
  chg.textContent = (delta > 0 ? '▲ ' : '▼ ') + fmt(Math.abs(delta)) + ' تومان (' + fmt2(pct) + '٪)';
  chg.className = 'hero-change ' + (delta > 0 ? 'pos' : 'neg');
}

export function renderRates() {
  const r = rates();
  // هشدارهای نرخ دستی در تب تنظیمات نمایش داده می‌شوند تا هنگام ویرایش دیده شوند.
  for (const [id, text] of [['mazaneh-warning', mazanehWarning(r)], ['abshode-warning', abshodeWarning(r)], ['coin-warning', coinWarning()]]) {
    $(id).textContent = text; $(id).hidden = !text;
  }
  $('r-mazaneh').innerHTML = tomans(r.mazaneh);
  renderHero(r);
  $('r-g24').innerHTML = tomans(r.geram24);
  $('r-mazaneh-meta').textContent = useLive() ? 'محاسبه‌شده از گرم ۱۸' : manualRateCaption('مظنه دستی', state.S.mazanehAt);
  $('r-g24-meta').textContent = state.S.abshodeMode === 'derived'
    ? 'محاسبه‌شده از گرم ۱۸؛ مبنای آب‌شده فعلی' : 'محاسبه‌شده از گرم ۱۸؛ نرخ آب‌شده جدا در تنظیمات است';

  renderFx();

  const wrap = $('coinRates');
  wrap.replaceChildren();
  for (const key of Object.keys(E.COINS)) {
    const d = E.coinDeal({ price: coinPrice(key), count: 1, coinKey: key, geram24: r.geram24 });
    const autoCoin = useLive() && key === 'emami' && state.LIVE.coinEmami != null;
    const bb = bonbastCoin(key);
    const source = autoCoin ? rateCaption({ src: state.LIVE.src, at: state.LIVE.coinAt })
      : bb ? rateCaption({ src: 'bonbast', at: state.LIVE.bbCoins.at })
      : 'قیمت دستی / ذخیره‌شده';
    if (bb) {
      // سکه از bonbast: فروش به‌عنوان عدد اصلی، خرید کنار آن
      wrap.insertAdjacentHTML('beforeend', `
        <div class="rate-row">
          <span class="lbl">${d.title}<small class="rate-meta">${source}${bb.buy != null ? ` · خرید ${fmt(bb.buy)}` : ''}</small></span>
          <span class="val">${tomans(bb.sell)}</span>
        </div>`);
    } else {
      wrap.insertAdjacentHTML('beforeend', `
        <div class="rate-row">
          <span class="lbl">${d.title}<small class="rate-meta">${source}</small></span>
          <span class="val">${tomans(coinPrice(key))}</span>
        </div>`);
    }
  }
  // امامی bonbast جدا نشان داده می‌شود تا اختلاف با TGJU دیده و قابل استفاده باشد
  const bbEmami = bonbastCoinEmami();
  if (bbEmami) {
    wrap.insertAdjacentHTML('beforeend', `
      <div class="rate-row">
        <span class="lbl">سکه امامی (bonbast)<small class="rate-meta">${rateCaption({ src: 'bonbast', at: state.LIVE.bbCoins.at })}${bbEmami.buy != null ? ` · خرید ${fmt(bbEmami.buy)}` : ''}</small></span>
        <span class="val">${tomans(bbEmami.sell)}</span>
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
export function readBuy() {
  return { w: readNumber('b-weight', 0, 1e7), unit: $('b-unit').value, karat: +$('b-karat').value,
    ojratPct: readNumber('b-ojrat', 0, 100, true), soodPct: readNumber('b-sood', 0, 100, true), taxPct: readNumber('b-tax', 0, 100, true) };
}

export function renderBuy() {
  const p = readBuy();
  const r = rates();
  const res = $('buy-result');
  $('b-rate-note').textContent = `مبنای محاسبه: هر گرم ${fa(p.karat)} عیار ${fmt(r.geram24 * p.karat / 24)} تومان بدون اجرت · ${goldRateCaption()}`;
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
      <div class="line total"><span>مبلغ قابل پرداخت</span><span>${fmt(b.total)} تومان</span></div>
      <div class="hint">مبنا: ${goldRateCaption()}</div>`;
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
export function renderSell() {
  const r = rates();
  const warning = abshodeWarning(r);
  $('s-rate-note').textContent = `مبنای فروش: هر گرم آب‌شده ${fmt(r.abshode)} تومان · ${abshodeRateCaption()}`;
  $('s-rate-warning').textContent = warning; $('s-rate-warning').hidden = !warning;
  const w = readNumber('s-weight', 0, 1e7);
  const karat = +$('s-karat').value;
  const fee = readNumber('s-fee', 0, 100, true);
  const res = $('sell-result');
  if (w === null || fee === null) { showError(res, 'وزن و کارمزد را معتبر وارد کنید؛ کارمزد بین ۰ تا ۱۰۰ درصد باشد.'); }
  else if (w > 0) {
    const s = E.sellGold({ weight: w, karat, geram24: r.geram24, abshodeRate: r.abshode, feePct: fee });
    const pure = w * karat / 24;
    res.hidden = false;
    res.innerHTML = `
      <div class="line dim"><span>وزن خالص (${fa(fmt2(pure))} گرم ۲۴)</span><span>${fmt(r.abshode)} هر گرم</span></div>
      <div class="line"><span>ارزش ذاتی طلا</span><span>${fmt(s.value)}</span></div>
      <div class="line neg"><span>اجرت صرافی (${fa(fmt2(fee))}٪)</span><span>${fmt(s.fee)}</span></div>
      <div class="line dim"><span>هر گرم خالص دریافتی</span><span>${fmt(s.netPerGram)}</span></div>
      <div class="line total"><span>پول دست شما</span><span>${fmt(s.net)} تومان</span></div>
      <div class="hint">مبنا: ${abshodeRateCaption()}</div>`;
  } else res.hidden = true;
}

export function renderAll() {
  renderRates(); renderBuy(); renderSell(); renderCoin();
}
