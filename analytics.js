/* رابط تحلیل‌های فاز ۸: مقایسه بازده، حباب سکه امامی و شبیه‌سازی تاریخی */
import { state } from './config.js';
import { $ } from './util.js';
import { fa, fmt, fmt2, gramText } from './format.js';
import { readNumber } from './input.js';
import { rates, coinPrice } from './rates.js';
import { getHistoryPoints } from './chart.js';
import * as A from './analytics-core.js';

const E = window.GoldEngine;
const fmtM = n => (n == null || !Number.isFinite(n) ? '—' : fmt(E.roundMoneyDisplay(n)));

function effectiveBuyPct() {
  const S = state.S;
  if (!S) return 0;
  const r = E.buyGold({ weight: 1, geram18: 1000, ojratPct: S.ojrat, soodPct: S.sood, taxPct: S.tax });
  return r.perGramTotal > 0 ? (r.perGramTotal / 1000 - 1) * 100 : 0;
}

function pctSigned(n) {
  if (n == null || !Number.isFinite(n)) return '—';
  const text = `${fmt2(Math.abs(n))}٪`;
  return n > 0 ? `+${text}` : n < 0 ? `−${text}` : text;
}

function renderYieldCompare(history) {
  const el = $('yield-compare');
  if (!el) return;
  const S = state.S || {};
  const buyPct = effectiveBuyPct();
  const sellPct = Number(S.fee) || 0;
  const rows = A.compareRanges(history, { now: Date.now(), buyCostPct: buyPct, sellFeePct: sellPct });
  const limited = rows.find(r => r.ok && r.limitedByHistory);
  const body = rows.map(r => {
    const label = r.label || A.getRange(r.rangeKey).label;
    if (!r.ok) {
      const msg = (r.error === 'no_data' || r.error === 'insufficient_data') ? 'داده کافی نیست' : '—';
      return `<tr class="yield-row"><td class="yield-range">${label}</td><td class="yield-val yield-empty" colspan="2">${msg}</td></tr>`;
    }
    const clsG = r.grossPct > 0 ? 'pos' : r.grossPct < 0 ? 'neg' : '';
    const clsN = r.netPct > 0 ? 'pos' : r.netPct < 0 ? 'neg' : '';
    const mark = r.limitedByHistory ? ' <span class="yield-mark" title="محدود به تاریخچه موجود">*</span>' : '';
    return `<tr class="yield-row${r.limitedByHistory ? ' yield-limited' : ''}">
      <td class="yield-range">${label}${mark}</td>
      <td class="yield-val ${clsG}" dir="ltr">${pctSigned(r.grossPct)}</td>
      <td class="yield-val ${clsN}" dir="ltr">${pctSigned(r.netPct)}</td>
    </tr>`;
  }).join('');
  el.innerHTML = `<table class="yield-table" aria-label="مقایسه بازده در بازه‌ها">
    <thead><tr><th scope="col">بازه</th><th scope="col">ناخالص</th><th scope="col">خالص</th></tr></thead>
    <tbody>${body}</tbody>
  </table>`;
  const note = $('yield-note');
  if (note) {
    let text = `خالص با هزینه خرید ${fmt2(buyPct)}٪ (اجرت/سود/مالیات) و کارمزد فروش ${fmt2(sellPct)}٪ محاسبه شده است.`;
    if (limited) {
      text += ' * بازه‌های ستاره‌دار فقط تا سقف تاریخچه موجود محاسبه شده‌اند؛ تاریخچه سکه و ارز موجود نیست.';
    } else {
      text += ' تاریخچه سکه و ارز موجود نیست؛ مقایسه فقط قیمت طلا و اثر هزینه‌هاست.';
    }
    note.textContent = text;
  }
}

function renderBubble() {
  const el = $('bubble-result');
  if (!el) return;
  const g = rates().geram18;
  const price = coinPrice('emami');
  if (!(g > 0) || !(price > 0)) {
    el.innerHTML = '<div class="line dim"><span>قیمت سکه یا نرخ گرم ۱۸ در دسترس نیست.</span><span></span></div>';
    return;
  }
  const b = E.coinBubble({ price, coinKey: 'emami', geram18: g, count: 1 });
  if (!b || !b.valid) {
    el.innerHTML = '<div class="line dim"><span>محاسبه حباب ممکن نشد.</span><span></span></div>';
    return;
  }
  const cls = b.bubbleEach > 0 ? 'pos' : b.bubbleEach < 0 ? 'neg' : '';
  el.innerHTML = `
    <div class="line"><span>قیمت بازار هر سکه</span><span>${fmtM(price)} تومان</span></div>
    <div class="line dim"><span>ارزش نظری هر سکه</span><span>${fmtM(b.intrinsicEach)} تومان</span></div>
    <div class="line ${cls}"><span>حباب هر سکه</span><span>${fmtM(b.bubbleEach)} تومان (${fmt2(b.bubblePct)}٪)</span></div>`;
}

function renderSimulation(history) {
  const el = $('sim-result');
  const input = $('sim-amount');
  if (!el || !input) return;
  const note = $('sim-note');
  const raw = input.value.trim();
  if (!raw) {
    el.innerHTML = '<div class="line dim"><span>مبلغ سرمایه‌گذاری را وارد کنید.</span><span></span></div>';
    if (note) note.textContent = '';
    return;
  }
  const amount = readNumber('sim-amount', 1000, 1e15, true);
  if (amount == null) {
    el.innerHTML = '<div class="line neg"><span>مبلغ واردشده نامعتبر است.</span><span></span></div>';
    if (note) note.textContent = '';
    return;
  }
  const S = state.S || {};
  const buyPct = effectiveBuyPct();
  const sellPct = Number(S.fee) || 0;
  const sim = A.simulateHistorical(history, {
    amount, rangeKey: state.chartRange || '7d', now: Date.now(), buyFeePct: buyPct, sellFeePct: sellPct,
  });
  if (!sim.ok) {
    const msg = (sim.error === 'no_data' || sim.error === 'insufficient_data') ? 'داده تاریخچه برای این بازه کافی نیست.'
      : sim.error === 'invalid_amount' ? 'مبلغ واردشده نامعتبر است.'
      : sim.error === 'invalid_fee' ? 'درصد هزینه نامعتبر است.' : 'شبیه‌سازی ممکن نشد.';
    el.innerHTML = `<div class="line dim"><span>${msg}</span><span></span></div>`;
    if (note) note.textContent = '';
    return;
  }
  const cls = sim.profit > 0 ? 'pos' : sim.profit < 0 ? 'neg' : '';
  el.innerHTML = `
    <div class="line dim"><span>بازه واقعی</span><span>${fa(A.formatJalali(sim.startT))} تا ${fa(A.formatJalali(sim.endT))}</span></div>
    <div class="line dim"><span>قیمت شروع / پایان</span><span>${fmtM(sim.startPrice)} / ${fmtM(sim.endPrice)}</span></div>
    <div class="line"><span>گرم خریداری‌شده</span><span>${gramText(sim.grams)}</span></div>
    <div class="line dim"><span>هزینه خرید</span><span>${fmtM(sim.buyFee)} تومان</span></div>
    <div class="line dim"><span>کارمزد فروش</span><span>${fmtM(sim.sellFee)} تومان</span></div>
    <div class="line"><span>ارزش پایان</span><span>${fmtM(sim.finalValue)} تومان</span></div>
    <div class="line total ${cls}"><span>سود / زیان</span><span>${fmtM(sim.profit)} تومان (${fmt2(sim.returnPct)}٪)</span></div>`;
  if (note) {
    const notes = [`با هزینه خرید ${fmt2(sim.buyFeePct)}٪ و کارمزد فروش ${fmt2(sim.sellFeePct)}٪ از تنظیمات فعلی؛ خرید یک‌جا در ابتدای بازه و فروش در پایان داده موجود.`];
    if (sim.limitedByHistory) {
      notes.push(`بازه درخواستی کامل پوشش داده نشده؛ تاریخچه از ${fa(A.formatJalali(sim.availableFrom))} تا ${fa(A.formatJalali(sim.availableTo))} موجود است.`);
    }
    if (sim.gapsCount) notes.push(`${fa(sim.gapsCount)} شکاف داده در بازه وجود دارد.`);
    note.textContent = notes.join(' ');
  }
}

export function renderAnalytics() {
  const history = getHistoryPoints();
  renderYieldCompare(history);
  renderBubble();
  renderSimulation(history);
}

export function initAnalytics() {
  const input = $('sim-amount');
  if (!input) return;
  input.addEventListener('input', () => renderSimulation(getHistoryPoints()));
}
