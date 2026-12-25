/* نمودار هفتگی قیمت هر گرم طلای ۱۸ عیار از data/history.json */
import { state, HISTORY_URL } from './config.js';
import { $, validNumber } from './util.js';
import { fa, fmt, fmt2 } from './format.js';
import { getJSON } from './net.js';

const LS_HISTORY = 'goldyab.history.v1';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const W = 320, H = 132, PAD_X = 6, PAD_Y = 14;

function parseHistory(data) {
  if (!data || !Array.isArray(data.points)) return [];
  const out = [];
  for (const p of data.points) {
    if (!Array.isArray(p)) continue;
    const t = Number(p[0]), v = Number(p[1]);
    if (Number.isFinite(t) && validNumber(v, 1e6, 1e9) != null) out.push([t, v]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

function recent(points) {
  const cutoff = Date.now() - WEEK_MS;
  return points.filter(p => p[0] >= cutoff);
}

function loadCached() {
  try { return parseHistory(JSON.parse(localStorage.getItem(LS_HISTORY) || 'null')); } catch (e) { return []; }
}
function saveCached(points) {
  try { localStorage.setItem(LS_HISTORY, JSON.stringify({ points })); } catch (e) { /* حافظه در دسترس نیست */ }
}

function dayLabel(t) {
  return new Date(t).toLocaleDateString('fa-IR', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Tehran' });
}

function renderChart(points) {
  const svg = $('goldChart');
  const meta = $('chart-meta');
  const days = $('chart-days');
  const pts = recent(points);
  if (pts.length < 2) {
    svg.innerHTML = '';
    svg.hidden = true;
    days.textContent = '';
    meta.textContent = 'نمودار بعد از ثبت چند نرخ تازه پر می‌شود.';
    return;
  }
  const values = pts.map(p => p[1]);
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const x = i => PAD_X + (i / (pts.length - 1)) * (W - PAD_X * 2);
  const y = v => PAD_Y + (1 - (v - min) / span) * (H - PAD_Y * 2);
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
  const area = `${PAD_X},${H - PAD_Y} ${line} ${(W - PAD_X).toFixed(1)},${H - PAD_Y}`;
  const last = pts[pts.length - 1];
  const first = pts[0];
  const change = last[1] - first[1];
  const pct = first[1] > 0 ? Math.abs(change) / first[1] * 100 : 0;
  const changeText = change === 0 ? 'بی‌تغییر'
    : `${change > 0 ? '▲' : '▼'} ${fmt(Math.abs(change))} تومان (${fmt2(pct)}٪)`;
  svg.hidden = false;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `
    <defs>
      <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--gold)" stop-opacity=".32"/>
        <stop offset="100%" stop-color="var(--gold)" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <polygon points="${area}" fill="url(#chartFill)"/>
    <polyline points="${line}" fill="none" stroke="var(--gold)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(pts.length - 1).toFixed(1)}" cy="${y(last[1]).toFixed(1)}" r="3.2" fill="var(--gold)"/>`;
  days.textContent = `${dayLabel(first[0])} تا ${dayLabel(last[0])}`;
  meta.innerHTML = `
    <span class="chart-range">
      <span class="chart-max pos" title="بیشترین"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>${fmt(max)}</span>
      <span class="chart-min neg" title="کمترین"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>${fmt(min)}</span>
    </span>
    <span class="chart-change ${change > 0 ? 'pos' : change < 0 ? 'neg' : ''}">${changeText}</span>`;
}

export function renderChartFromCache() {
  renderChart(state.history || loadCached());
}

export async function refreshHistory() {
  const d = await getJSON(HISTORY_URL).catch(() => null);
  const points = parseHistory(d);
  if (points.length) {
    state.history = points;
    saveCached(points);
  }
  renderChart(state.history || loadCached());
}
