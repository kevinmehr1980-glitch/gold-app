/* تب سکه: گروه (بانک مرکزی / پارسیان) و نوع سکه */
import { state } from './config.js';
import { $ } from './util.js';
import { fmt, fa } from './format.js';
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
  setFieldError($('c-count'), validCount ? '' : 'تعداد باید عدد صحیح و حداقل یک باشد.');
  const res = $('coin-result');
  if (price === null || !validCount) { showError(res, 'قیمت و تعداد را معتبر وارد کنید؛ تعداد باید عدد صحیح و حداقل یک باشد.'); }
  else if (price > 0) {
    const d = E.coinDeal({ price, count, coinKey: key, geram24: rates().geram24 });
    res.hidden = false;
    res.innerHTML = `
      <div class="line dim"><span>ارزش طلای هر سکه</span><span>${fmt(d.intrinsicEach)}</span></div>
      <div class="line dim"><span>ارزش طلای ${fa(count)} سکه</span><span>${fmt(d.intrinsic)}</span></div>
      <div class="line total"><span>مبلغ کل خرید</span><span>${fmt(d.total)} تومان</span></div>`;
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
