/* تب سکه: گروه (بانک مرکزی / پارسیان) و نوع سکه */
import { state } from './config.js';
import { $ } from './util.js';
import { fmt, fa, fmt2 } from './format.js';
import { readNumber, setInput, setFieldError, showError } from './input.js';
import { rates, defaultCoinPrice } from './rates.js';

const E = window.GoldEngine;

export function coinSource() { return state.coinGroup === 'par' ? E.PARSIAN : E.COINS; }

// دو مرحله‌ای: گروه و سپس نوع سکه؛ هر دو با دکمه، بدون منوی بازشو
export function initCoinType() {
  const src = coinSource();
  if (!src[state.coinKey]) state.coinKey = Object.keys(src)[0];
  $('c-group').querySelectorAll('.opt').forEach(b => {
    const on = b.dataset.v === state.coinGroup;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  });
  $('c-type').innerHTML = Object.keys(src)
    .map(k => `<button type="button" class="opt${k === state.coinKey ? ' on' : ''}" data-k="${k}" aria-pressed="${k === state.coinKey}">${src[k].title}</button>`).join('');
}

export function renderCoin() {
  const key = state.coinKey;
  if (!$('c-price').value) setInput('c-price', defaultCoinPrice(key));
  const price = readNumber('c-price', 0, 1e12);
  const count = readNumber('c-count', 0, 1e6);
  const validCount = Number.isInteger(count) && count >= 1;
  setFieldError($('c-count'), validCount ? '' : 'تعداد باید عددی صحیح و حداقل ۱ باشد.');
  const res = $('coin-result');
  if (price === null || !validCount) { showError(res, 'قیمت را درست وارد کنید و تعداد هم باید عددی صحیح و حداقل ۱ باشد.'); }
  else if (price > 0) {
    const g = rates().geram18;
    const d = E.coinDeal({ price, count, coinKey: key, geram18: g });
    const th = E.coinTheoretical({ coinKey: key, geram18: g, count });
    const be = E.coinBreakEven({ price, coinKey: key, geram18: g, feePct: state.S.fee, count });
    if (!th.valid || !be.valid) showError(res, th.error || be.error);
    else {
      res.hidden = false;
      res.innerHTML = `
        <div class="line dim"><span>ارزش نظری هر سکه</span><span>${fmt(th.intrinsicEach)}</span></div>
        <div class="line dim"><span>ارزش نظری ${fa(count)} سکه</span><span>${fmt(th.intrinsic)}</span></div>
        <div class="line dim"><span>قیمت سربه‌سر گرم ۱۸ (کارمزد ${fa(fmt2(state.S.fee))}٪)</span><span>${fmt(be.breakEvenGeram18)}</span></div>
        <div class="line total"><span>مبلغ کل خرید</span><span>${fmt(d.total)} تومان</span></div>`;
    }
  } else res.hidden = true;
}

export function initCoinEvents() {
  $('c-count').addEventListener('input', renderCoin);
  $('c-group').addEventListener('click', e => {
    const b = e.target.closest('.opt'); if (!b) return;
    state.coinGroup = b.dataset.v; state.coinKey = '';
    initCoinType(); setInput('c-price', defaultCoinPrice(state.coinKey)); renderCoin();
  });
  $('c-type').addEventListener('click', e => {
    const b = e.target.closest('.opt'); if (!b) return;
    state.coinKey = b.dataset.k; initCoinType(); setInput('c-price', defaultCoinPrice(state.coinKey)); renderCoin();
  });
  $('c-price').addEventListener('input', renderCoin);
}
