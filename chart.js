/* نمودار قیمت گرم ۱۸ عیار با بازه‌های شمسی، شکاف داده، افت، نقاط معامله و آمار بازه (فاز ۸) */
import { state, HISTORY_URL } from './config.js';
import { $ } from './util.js';
import { fa, fmt, fmt2, gramText } from './format.js';
import { getJSON } from './net.js';
import * as A from './analytics-core.js';

const E = window.GoldEngine;
const LS_HISTORY = 'goldyab.history.v1';
const W = 320, H = 160, PAD_X = 8, PAD_TOP = 14, PAD_BOTTOM = 26;
const fmtM = n => fmt(E.roundMoneyDisplay(n));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function loadCached() {
  try { return A.parseHistory(JSON.parse(localStorage.getItem(LS_HISTORY) || 'null')); } catch (e) { return []; }
}
function saveCached(points) {
  try { localStorage.setItem(LS_HISTORY, JSON.stringify({ points })); } catch (e) { /* حافظه در دسترس نیست */ }
}

export function setChartRange(key) {
  state.chartRange = A.getRange(key).key;
  return state.chartRange;
}

function renderRangeButtons() {
  const rangeKey = A.getRange(state.chartRange || '7d').key;
  document.querySelectorAll('#chart-ranges [data-range]').forEach(btn => {
    const on = btn.dataset.range === rangeKey;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  });
}

function renderChart(points) {
  const clean = A.cleanPoints(points);
  const now = Date.now();
  const rangeKey = A.getRange(state.chartRange || '7d').key;
  const stats = A.computeSeriesStats(clean, { rangeKey, now });
  const svg = $('goldChart');
  const meta = $('chart-meta');
  const days = $('chart-days');
  const statsEl = $('chart-stats');
  const notice = $('chart-notice');
  const tradesEl = $('chart-trades');
  const rangeLabel = A.getRange(rangeKey).label;
  renderRangeButtons();

  if (!stats.ok) {
    svg.innerHTML = ''; svg.hidden = true;
    days.textContent = rangeLabel; meta.innerHTML = ''; statsEl.innerHTML = '';
    if (tradesEl) { tradesEl.hidden = true; tradesEl.textContent = ''; }
    if (notice) {
      notice.hidden = false;
      notice.textContent = stats.error === 'no_data' ? 'داده تاریخچه برای این بازه موجود نیست.' : 'داده تاریخچه کافی نیست.';
    }
    return;
  }

  if (stats.count < 2) {
    svg.innerHTML = ''; svg.hidden = true;
    days.textContent = rangeLabel;
    meta.innerHTML = '';
    statsEl.innerHTML = '<div class="stats-panel"><div class="stats-empty">برای این بازه حداقل دو نقطه داده لازم است.</div></div>';
    if (tradesEl) { tradesEl.hidden = true; tradesEl.textContent = ''; }
    if (notice) { notice.hidden = false; notice.textContent = 'داده کافی برای نمودار این بازه موجود نیست.'; }
    return;
  }

  const db = state.portfolio;
  const markers = db ? A.selectTradeMarkers(db.transactions, {
    portfolioId: db.activeId, from: stats.requestedStart ?? stats.from, to: stats.requestedEnd,
  }) : [];

  const values = stats.points.map(p => p[1]).concat(markers.map(m => m.pricePerGram));
  const minVal = Math.min(...values), maxVal = Math.max(...values);
  const pad = (maxVal - minVal) * 0.06 || Math.max(maxVal * 0.001, 1);
  const yMin = minVal - pad, yMax = maxVal + pad;
  const spanY = yMax - yMin || 1;
  const tMin = stats.points[0][0], tMax = stats.points[stats.points.length - 1][0];
  const spanX = tMax - tMin || 1;
  const x = t => PAD_X + ((t - tMin) / spanX) * (W - PAD_X * 2);
  const y = v => PAD_TOP + (1 - (v - yMin) / spanY) * (H - PAD_TOP - PAD_BOTTOM);
  const plotBottom = H - PAD_BOTTOM;

  const segments = stats.segments || A.splitSegments(stats.points);
  let plots = '';
  for (const seg of segments) {
    if (seg.length >= 2) {
      const line = seg.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
      const area = `${x(seg[0][0]).toFixed(1)},${plotBottom} ${line} ${x(seg[seg.length - 1][0]).toFixed(1)},${plotBottom}`;
      plots += `<polygon points="${area}" fill="url(#chartFill)"/>`;
      plots += `<polyline points="${line}" fill="none" stroke="var(--gold)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    } else {
      plots += `<circle cx="${x(seg[0][0]).toFixed(1)}" cy="${y(seg[0][1]).toFixed(1)}" r="2.4" fill="var(--gold)"/>`;
    }
  }
  const last = stats.points[stats.points.length - 1];
  const lastDot = `<circle cx="${x(last[0]).toFixed(1)}" cy="${y(last[1]).toFixed(1)}" r="3.2" fill="var(--gold)"/>`;

  // محور شمسی: برای ۲۴ ساعت ساعت تهران و برای بازه‌های بلندتر تاریخ شمسی
  const isDay = rangeKey === '24h';
  const tickLabel = t => isDay ? fa(A.formatTehranTime(t)) : fa(A.formatJalali(t, 'md'));
  const tickTimes = [tMin, tMin + spanX / 2, tMax];
  const ticks = tickTimes.map((t, i) =>
    `<text x="${x(t).toFixed(1)}" y="${H - 7}" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}" class="chart-axis-label">${esc(tickLabel(t))}</text>`).join('');
  const x0 = x(tMin).toFixed(1), x1 = x(tMax).toFixed(1);
  const grid = `<line x1="${PAD_X}" y1="${PAD_TOP + 4}" x2="${W - PAD_X}" y2="${PAD_TOP + 4}" class="chart-grid"/>` +
    `<line x1="${PAD_X}" y1="${plotBottom - 4}" x2="${W - PAD_X}" y2="${plotBottom - 4}" class="chart-grid"/>` +
    `<line x1="${x0}" y1="${plotBottom}" x2="${x1}" y2="${plotBottom}" class="chart-axis"/>`;

  const markerSvg = markers.map(m => {
    const tx = Math.min(tMax, Math.max(tMin, m.at));
    const color = m.type === 'buy' ? 'var(--green)' : 'var(--red)';
    const label = `${m.type === 'buy' ? 'خرید' : 'فروش'} ${gramText(m.weight)} · ${fmtM(m.pricePerGram)} تومان`;
    return `<g class="trade-marker"><circle cx="${x(tx).toFixed(1)}" cy="${y(m.pricePerGram).toFixed(1)}" r="4" fill="${color}" stroke="var(--card)" stroke-width="1.2"><title>${esc(label)}</title></circle></g>`;
  }).join('');

  svg.hidden = false;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `
    <defs>
      <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--gold)" stop-opacity=".32"/>
        <stop offset="100%" stop-color="var(--gold)" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${grid}
    ${plots}
    ${lastDot}
    ${markerSvg}
    ${ticks}`;

  days.textContent = rangeLabel;
  const change = stats.changeAbs;
  const changeText = change === 0 ? 'بی‌تغییر'
    : `${change > 0 ? '▲' : '▼'} ${fmt(Math.abs(change))} تومان (${fmt2(Math.abs(stats.changePct))}٪)`;
  meta.innerHTML = `
    <span class="chart-range">
      <span class="chart-max pos" title="بیشترین"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>${fmt(stats.max.value)}</span>
      <span class="chart-min neg" title="کمترین"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>${fmt(stats.min.value)}</span>
    </span>
    <span class="chart-change ${change > 0 ? 'pos' : change < 0 ? 'neg' : ''}">${changeText}</span>`;

  const dd = stats.drawdown;
  const daysSpan = (stats.to - stats.from) / 86400000;
  const fromDate = fa(A.formatJalali(stats.from));
  const toDate = fa(A.formatJalali(stats.to));
  const ddMax = dd.maxDrawdownPct > 0
    ? `<span class="stat-value neg">${fmt2(dd.maxDrawdownPct)}٪</span><span class="stat-sub">${fmtM(dd.maxDrawdownAbs)} تومان</span>`
    : '<span class="stat-value">ندارد</span>';
  const ddNow = dd.currentDrawdownPct > 0
    ? `<span class="stat-value neg">${fmt2(dd.currentDrawdownPct)}٪</span>`
    : '<span class="stat-value">ندارد</span>';
  statsEl.innerHTML = `
    <div class="stats-panel">
      <div class="stats-range-row">
        <span class="stats-range-label">بازه واقعی</span>
        <span class="stats-range-value"><span class="stats-date" dir="ltr">${fromDate}</span><span class="stats-date-sep">تا</span><span class="stats-date" dir="ltr">${toDate}</span></span>
      </div>
      <div class="stats-tiles">
        <div class="stat-tile">
          <span class="stat-label">پوشش داده</span>
          <span class="stat-value">${fa(stats.count)} نقطه</span>
          <span class="stat-sub">${fmt2(daysSpan)} روز</span>
        </div>
        <div class="stat-tile">
          <span class="stat-label">افت جاری از سقف</span>
          ${ddNow}
        </div>
        <div class="stat-tile stat-wide">
          <span class="stat-label">حداکثر افت از سقف</span>
          ${ddMax}
        </div>
      </div>
    </div>`;

  const notes = [];
  if (stats.limitedByHistory) {
    notes.push(`بازه درخواستی کامل نیست؛ تاریخچه از ${fa(A.formatJalali(stats.availableFrom))} تا ${fa(A.formatJalali(stats.availableTo))} موجود است (آخرین داده: ${fa(A.formatJalali(stats.to))} ${fa(A.formatTehranTime(stats.to))}).`);
  }
  if (stats.gaps.length) {
    notes.push(`${fa(stats.gaps.length)} شکاف بیش از ۲ ساعته در بازه بود؛ خط نمودار در شکاف‌ها قطع شده است.`);
  }
  if (notice) {
    notice.hidden = !notes.length;
    notice.textContent = notes.join(' ');
  }
  if (tradesEl) {
    if (markers.length) {
      const buys = markers.filter(m => m.type === 'buy').length;
      const sells = markers.length - buys;
      tradesEl.hidden = false;
      tradesEl.innerHTML = `<span class="trade-legend"><i class="dot buy"></i>خرید ${fa(buys)}</span>` +
        `<span class="trade-legend"><i class="dot sell"></i>فروش ${fa(sells)}</span>` +
        `<span>نقاط معامله سبد فعال روی نمودار علامت‌گذاری شده‌اند.</span>`;
    } else {
      tradesEl.hidden = true;
      tradesEl.textContent = '';
    }
  }
}

export function getHistoryPoints() {
  return state.history || loadCached();
}

export function renderChartFromCache() {
  renderChart(getHistoryPoints());
}

export function initChartRangeEvents() {
  const box = $('chart-ranges');
  if (!box) return;
  box.addEventListener('click', e => {
    const btn = e.target.closest('button[data-range]');
    if (!btn) return;
    setChartRange(btn.dataset.range);
    renderChartFromCache();
    if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('goldyab:range'));
  });
}

export async function refreshHistory() {
  const d = await getJSON(HISTORY_URL).catch(() => null);
  const points = A.parseHistory(d);
  if (points.length) {
    state.history = points;
    saveCached(points);
  }
  renderChart(state.history || loadCached());
  if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('goldyab:history'));
}
