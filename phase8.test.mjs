/* تست فاز ۸: تقویم شمسی، بازه/شکاف، آمار و افت، مقایسه بازده، نقاط معامله، شبیه‌سازی و حباب */
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const E = require('./engine.js');
const ROOT = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(resolve(ROOT, p), 'utf8').replace(/^\uFEFF/, '');
const coreCode = read('analytics-core.js');
const A = await import('data:text/javascript;base64,' + Buffer.from(coreCode).toString('base64'));

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}
function close(got, want, eps = 1e-7) {
  return Number.isFinite(got) && Math.abs(got - want) <= Math.max(eps, Math.abs(want) * 1e-12);
}
function eqClose(name, got, want, eps = 1e-7) {
  check(name, close(got, want, eps), `got=${got} want=${want}`);
}

const HOUR = 3600000;
const DAY = 24 * HOUR;
const T = Date.UTC(2026, 0, 10, 12, 0, 0);
const NOW = Date.UTC(2026, 11, 20, 12, 0, 0);

// ---------- ۱) تقویم شمسی ----------
check('gregorianToJalali known Nowruz 1403', JSON.stringify(A.gregorianToJalali(2024, 3, 20)) === JSON.stringify({ jy: 1403, jm: 1, jd: 1 }));
check('gregorianToJalali known Nowruz 1404', JSON.stringify(A.gregorianToJalali(2025, 3, 21)) === JSON.stringify({ jy: 1404, jm: 1, jd: 1 }));
check('gregorianToJalali known Nowruz 1405', JSON.stringify(A.gregorianToJalali(2026, 3, 21)) === JSON.stringify({ jy: 1405, jm: 1, jd: 1 }));
check('gregorianToJalali 2026-12-26 = 1405/10/05', JSON.stringify(A.gregorianToJalali(2026, 12, 26)) === JSON.stringify({ jy: 1405, jm: 10, jd: 5 }));
check('gregorianToJalali rejects invalid input', A.gregorianToJalali(2026, 13, 1) === null && A.gregorianToJalali(2026, 1, 0) === null);
check('jalaliToGregorian known date', JSON.stringify(A.jalaliToGregorian(1405, 10, 5)) === JSON.stringify({ gy: 2026, gm: 12, gd: 26 }));
check('jalaliToGregorian rejects invalid month/day', A.jalaliToGregorian(1405, 13, 1) === null && A.jalaliToGregorian(1405, 1, 32) === null);
let roundTripOk = true;
for (let d = 0; d < 2500; d += 17) {
  const dt = new Date(Date.UTC(2020, 0, 1) + d * DAY);
  const j = A.gregorianToJalali(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  const g = A.jalaliToGregorian(j.jy, j.jm, j.jd);
  if (g.gy !== dt.getUTCFullYear() || g.gm !== dt.getUTCMonth() + 1 || g.gd !== dt.getUTCDate()) roundTripOk = false;
}
check('Jalali/Gregorian round-trip over 2500 days', roundTripOk);
check('formatJalali full/md/ym', A.formatJalali(T, 'full') === '1404/10/20' && A.formatJalali(T, 'md') === '10/20' && A.formatJalali(T, 'ym') === '1404/10');
check('Tehran timezone boundary: 20:30 UTC = 00:00 next Jalali day', A.formatJalali(Date.UTC(2026, 2, 20, 20, 30)) === '1405/01/01');
check('Tehran timezone boundary: one minute earlier is still 1404/12', (() => {
  const j = A.toJalali(Date.UTC(2026, 2, 20, 20, 29));
  return j.jy === 1404 && j.jm === 12;
})());
check('formatTehranTime adds +03:30', A.formatTehranTime(Date.UTC(2026, 11, 26, 4, 40)) === '08:10');
check('invalid ms returns null/empty', A.toJalali(NaN) === null && A.formatJalali(NaN) === '' && A.formatTehranTime(NaN) === '' && A.tehranParts(undefined) === null);

// ---------- ۲) پاک‌سازی/پارس تاریخچه ----------
const clean = A.cleanPoints([[T + 2 * HOUR, 25100000], [T, 25000000], [T + HOUR, 5e5], [T + HOUR, 2e9], [T, 24900000], [T + 3 * HOUR, 25200000], [NaN, 25000000], [T + 4 * HOUR, 'x']]);
check('cleanPoints filters range/invalid and sorts/dedupes', clean.length === 3 && clean[0][1] === 24900000 && clean[1][0] === T + 2 * HOUR && clean[2][0] === T + 3 * HOUR);
check('parseHistory rejects malformed shapes', A.parseHistory(null).length === 0 && A.parseHistory({ points: 'x' }).length === 0 && A.parseHistory({}).length === 0);
check('parseHistory parses valid points', A.parseHistory({ points: [[T, 25000000], [T + HOUR, 25100000]] }).length === 2);
check('RANGES has 24h/3d/7d/all', A.RANGES.length === 4 && ['24h', '3d', '7d', 'all'].every(k => A.RANGES.some(r => r.key === k)));
check('getRange falls back to 7d', A.getRange('nope').key === '7d');

// ---------- ۳) بازه، لنگر، محدودیت تاریخچه ----------
const series = [];
for (let i = 0; i <= 240; i++) series.push([NOW - (240 - i) * HOUR, 25000000 + Math.sin(i / 9) * 400000 + i * 1500]);
const f24 = A.filterRange(series, '24h', NOW);
const f3 = A.filterRange(series, '3d', NOW);
const f7 = A.filterRange(series, '7d', NOW);
const fall = A.filterRange(series, 'all', NOW);
check('24h window includes anchor and 25 inside points', f24.ok && f24.points.length === 26 && f24.points[0][0] === NOW - 25 * HOUR && f24.windowTo === NOW);
check('3d window includes anchor and 73 inside points', f3.ok && f3.points.length === 74 && f3.points[0][0] === NOW - 73 * HOUR);
check('7d window includes anchor and 169 inside points', f7.ok && f7.points.length === 170 && f7.points[0][0] === NOW - 169 * HOUR);
check('all window has all 241 points without limitation', fall.ok && fall.points.length === 241 && fall.limitedByHistory === false);
check('finite range fully covered is not limited', f24.limitedByHistory === false && f7.limitedByHistory === false);
check('range requests start at now-ms', f24.requestedStart === NOW - DAY && f7.requestedStart === NOW - 7 * DAY);
check('range without points returns no_data', (() => {
  const r = A.filterRange(series, '24h', NOW + 20 * DAY);
  return r.ok === false && r.error === 'no_data' && r.points.length === 0;
})());
check('short history marks limited coverage (no anchor)', (() => {
  const short = [[NOW - 5 * HOUR, 25000000], [NOW - 4 * HOUR, 25100000], [NOW - 3 * HOUR, 25200000], [NOW - 2 * HOUR, 25300000], [NOW - HOUR, 25400000]];
  const r = A.filterRange(short, '24h', NOW - 0);
  return r.ok && r.points.length === 5 && r.limitedByHistory === true;
})());
check('data ending early marks limited coverage', (() => {
  const r = A.filterRange(series, '24h', NOW + 3 * HOUR);
  return r.ok && r.limitedByHistory === true && r.points[r.points.length - 1][0] === NOW;
})());
check('large gap before cutoff does not use stale anchor as baseline', (() => {
  const sp = [[NOW - 48 * HOUR, 24000000], [NOW - HOUR, 25000000], [NOW, 25100000]];
  const r = A.filterRange(sp, '24h', NOW);
  return r.ok && r.points.length === 2 && r.points[0][0] === NOW - HOUR && r.limitedByHistory === true;
})());
check('all range respects now upper bound', (() => {
  const future = series.concat([[NOW + HOUR, 26000000]]);
  const r = A.filterRange(future, 'all', NOW);
  return r.ok && r.points.length === series.length && r.points[r.points.length - 1][0] === NOW;
})());
check('empty points returns no_data', A.filterRange([], '7d', NOW).error === 'no_data');

// ---------- ۴) شکاف داده و قطعه‌ها ----------
const gapped = [
  [NOW - 12 * HOUR, 25000000], [NOW - 11 * HOUR, 25100000], [NOW - 10 * HOUR, 25200000],
  [NOW - 5 * HOUR, 25300000], [NOW - 4 * HOUR, 25400000],
  [NOW - 2 * HOUR, 25500000], [NOW - HOUR, 25600000],
];
const gaps = A.findGaps(gapped);
check('findGaps detects one gap > 2h and ignores exact 2h boundary', gaps.length === 1 && gaps[0].gapMs === 5 * HOUR && gaps[0].fromT === NOW - 10 * HOUR && gaps[0].toT === NOW - 5 * HOUR);
check('findGaps ignores normal hourly intervals', A.findGaps(series.slice(0, 50)).length === 0);
const segs = A.splitSegments(gapped);
check('splitSegments splits at gaps', segs.length === 2 && segs[0].length === 3 && segs[1].length === 4);
check('splitSegments handles empty/single', A.splitSegments([]).length === 0 && A.splitSegments([[T, 25000000]]).length === 1);
check('stats reports gaps and segments on gapped data', (() => {
  const st = A.computeSeriesStats(gapped, { rangeKey: '24h', now: NOW });
  return st.ok && st.gaps.length === 1 && st.segments.length === 2 && st.count === 7;
})());

// ---------- ۵) آمار و افت با نمونه مرجع مستقل ----------
const REF = 1000000;
const refPts = [[T, 100 * REF], [T + HOUR, 120 * REF], [T + 2 * HOUR, 90 * REF], [T + 3 * HOUR, 130 * REF], [T + 4 * HOUR, 110 * REF]];
const stRef = A.computeSeriesStats(refPts, { rangeKey: 'all', now: T + 4 * HOUR });
check('stats count/from/to', stRef.ok && stRef.count === 5 && stRef.from === T && stRef.to === T + 4 * HOUR);
eqClose('stats first/last price', stRef.firstPrice, 100 * REF);
eqClose('stats last price', stRef.lastPrice, 110 * REF);
eqClose('stats change amount', stRef.changeAbs, 10 * REF);
eqClose('stats change pct', stRef.changePct, 10);
check('stats min/max with times', stRef.min.value === 90 * REF && stRef.min.t === T + 2 * HOUR && stRef.max.value === 130 * REF && stRef.max.t === T + 3 * HOUR);
eqClose('stats max drawdown pct (120->90)', stRef.drawdown.maxDrawdownPct, 25);
eqClose('stats max drawdown amount', stRef.drawdown.maxDrawdownAbs, 30 * REF);
check('stats max drawdown peak/trough', stRef.drawdown.peakValue === 120 * REF && stRef.drawdown.peakT === T + HOUR && stRef.drawdown.troughValue === 90 * REF && stRef.drawdown.troughT === T + 2 * HOUR);
eqClose('stats current drawdown from high (130->110)', stRef.drawdown.currentDrawdownPct, (20 / 130) * 100);
check('stats current drawdown high', stRef.drawdown.highValue === 130 * REF && stRef.drawdown.highT === T + 3 * HOUR);
const mono = A.computeDrawdown([[T, 100], [T + HOUR, 110], [T + 2 * HOUR, 120]]);
check('monotonic increase has zero drawdown', mono.maxDrawdownPct === 0 && mono.currentDrawdownPct === 0 && mono.maxDrawdownAbs === 0);
check('empty drawdown is zero', A.computeDrawdown([]).maxDrawdownPct === 0 && A.computeDrawdown(null).maxDrawdownPct === 0);
check('flat series has zero drawdown', A.computeDrawdown([[T, 100], [T + HOUR, 100]]).maxDrawdownPct === 0);
check('single point stats ok but count 1', (() => {
  const s = A.computeSeriesStats([[T, 25000000]], { rangeKey: 'all', now: T });
  return s.ok && s.count === 1 && s.changeAbs === 0;
})());

// ---------- ۶) مقایسه بازده ----------
const yPts = [[T, 100 * REF], [T + HOUR, 110 * REF]];
const y = A.yieldComparison(yPts, { rangeKey: 'all', now: T + HOUR, buyCostPct: 10, sellFeePct: 5 });
eqClose('yield gross pct', y.grossPct, 10);
eqClose('yield net pct after 10% buy and 5% sell cost', y.netPct, ((110 * 0.95) / (100 * 1.1) - 1) * 100);
eqClose('yield cost drag pct', y.costDragPct, 15);
check('yield result metadata/costs', y.ok && y.startPrice === 100 * REF && y.endPrice === 110 * REF && y.buyCostPct === 10 && y.sellFeePct === 5);
check('yield without costs equals gross', (() => {
  const r = A.yieldComparison(yPts, { rangeKey: 'all', now: T + HOUR });
  return close(r.netPct, r.grossPct);
})());
check('yield rejects invalid costs', A.yieldComparison(yPts, { rangeKey: 'all', now: T + HOUR, buyCostPct: -1 }).error === 'invalid_cost' &&
  A.yieldComparison(yPts, { rangeKey: 'all', now: T + HOUR, sellFeePct: 101 }).error === 'invalid_cost');
check('yield rejects insufficient data', A.yieldComparison([[T, 25000000]], { rangeKey: 'all', now: T }).error === 'insufficient_data');
check('yield rejects no data', A.yieldComparison([], { rangeKey: 'all', now: T }).error === 'no_data');
const cmp = A.compareRanges(series, { now: NOW, buyCostPct: 10, sellFeePct: 1 });
check('compareRanges returns four range rows', cmp.length === 4 && cmp.map(r => r.rangeKey).join(',') === '24h,3d,7d,all' && cmp.every(r => r.ok));
eqClose('compareRanges 24h net matches independent formula', cmp[0].netPct,
  ((cmp[0].endPrice * 0.99) / (cmp[0].startPrice * 1.1) - 1) * 100);
check('compareRanges marks limited short-history range', (() => {
  const short = series.slice(-10);
  const rows = A.compareRanges(short, { now: NOW, buyCostPct: 0, sellFeePct: 0 });
  return rows.find(r => r.rangeKey === '24h').limitedByHistory === true && rows.find(r => r.rangeKey === 'all').limitedByHistory === false;
})());

// ---------- ۷) نقاط معامله ----------
const txs = [
  { id: 'tx1', type: 'buy', portfolioId: 'p1', at: T + 1800000, weight: 2, pricePerGram: 100, fee: 5, invoiceNo: 'INV-1' },
  { id: 'tx2', type: 'sell', portfolioId: 'p1', at: T + 2 * HOUR, weight: 1, pricePerGram: 120, fee: 2 },
  { id: 'tx3', type: 'transfer', portfolioId: 'p1', fromId: 'p1', toId: 'p2', at: T + HOUR, weight: 5 },
  { id: 'tx4', type: 'fee', portfolioId: 'p1', at: T + HOUR, amount: 1000 },
  { id: 'tx5', type: 'buy', portfolioId: 'p2', at: T + HOUR, weight: 1, pricePerGram: 110 },
  { id: 'tx6', type: 'buy', portfolioId: 'p1', at: T + 3 * HOUR, weight: 1, pricePerGram: 115 },
  { id: 'tx7', type: 'buy', portfolioId: 'p1', at: T + HOUR, weight: 0, pricePerGram: 110 },
];
const markers = A.selectTradeMarkers(txs, { portfolioId: 'p1', from: T, to: T + 2 * HOUR });
check('trade markers filter active portfolio, buy/sell, range and positive weight', markers.length === 2 && markers[0].id === 'tx1' && markers[1].id === 'tx2');
check('trade marker fields and values', markers[0].type === 'buy' && markers[0].value === 200 && markers[0].fee === 5 && markers[0].invoiceNo === 'INV-1' &&
  markers[1].type === 'sell' && markers[1].value === 120);
check('trade markers sorted by time', markers[0].at < markers[1].at);
check('trade markers empty for missing portfolio/bad input', A.selectTradeMarkers(txs, {}).length === 0 &&
  A.selectTradeMarkers(null, { portfolioId: 'p1' }).length === 0 && A.selectTradeMarkers([], { portfolioId: 'p1' }).length === 0);
check('trade markers ignore invalid price', A.selectTradeMarkers([{ id: 'x', type: 'buy', portfolioId: 'p1', at: T, weight: 1, pricePerGram: 0 }], { portfolioId: 'p1' }).length === 0);
check('selectTradeMarkers does not mutate transactions', txs.length === 7 && txs[0].id === 'tx1');

// ---------- ۸) شبیه‌سازی تاریخی ----------
const simPts = [[T, 100 * REF], [T + 2 * HOUR, 120 * REF]];
const sim = A.simulateHistorical(simPts, { amount: 1100 * REF, rangeKey: 'all', now: T + 2 * HOUR, buyFeePct: 10, sellFeePct: 5 });
check('simulation ok and metadata', sim.ok && sim.rangeKey === 'all' && sim.amount === 1100 * REF && sim.startPrice === 100 * REF && sim.endPrice === 120 * REF);
eqClose('simulation grams with 10% buy cost', sim.grams, 10);
eqClose('simulation buy fee amount', sim.buyFee, 100 * REF);
eqClose('simulation sell fee amount', sim.sellFee, 60 * REF);
eqClose('simulation final value', sim.finalValue, 1140 * REF);
eqClose('simulation profit', sim.profit, 40 * REF);
eqClose('simulation return pct', sim.returnPct, (40 / 1100) * 100);
eqClose('simulation gross return pct', sim.grossReturnPct, 20);
check('simulation without fees', (() => {
  const s = A.simulateHistorical(simPts, { amount: 1000 * REF, rangeKey: 'all', now: T + 2 * HOUR });
  return s.ok && close(s.grams, 10) && close(s.finalValue, 1200 * REF) && close(s.profit, 200 * REF);
})());
check('simulation rejects invalid amount', ['0', '-5', 'abc', Infinity].every(a =>
  A.simulateHistorical(simPts, { amount: a, rangeKey: 'all', now: T + 2 * HOUR }).error === 'invalid_amount'));
check('simulation rejects invalid fees', A.simulateHistorical(simPts, { amount: 1000 * REF, rangeKey: 'all', now: T + 2 * HOUR, buyFeePct: -1 }).error === 'invalid_fee' &&
  A.simulateHistorical(simPts, { amount: 1000 * REF, rangeKey: 'all', now: T + 2 * HOUR, sellFeePct: 101 }).error === 'invalid_fee');
check('simulation rejects insufficient data', A.simulateHistorical([[T, 25000000]], { amount: 1000 * REF, rangeKey: 'all', now: T }).error === 'insufficient_data');
check('simulation rejects no data', A.simulateHistorical([], { amount: 1000, rangeKey: 'all', now: T }).error === 'no_data');
check('simulation warns on limited history/gaps', (() => {
  const sp = [[NOW - 12 * HOUR, 25000000], [NOW - 10 * HOUR, 25200000], [NOW - HOUR, 25500000]];
  const s = A.simulateHistorical(sp, { amount: 1e8, rangeKey: '24h', now: NOW, buyFeePct: 0, sellFeePct: 0 });
  return s.ok && s.limitedByHistory === true && s.gapsCount === 1;
})());

// ---------- ۹) حباب با موتور (نمونه مرجع مستقل) ----------
const coinG = 25000000, coinPrice = 253000000;
const cdef = E.COINS.emami;
const refIntrinsic = cdef.weight * (cdef.purity / 0.75) * coinG;
const refBubble = coinPrice - refIntrinsic;
const refBubblePct = (refBubble / refIntrinsic) * 100;
const bub = E.coinBubble({ price: coinPrice, coinKey: 'emami', geram18: coinG, count: 1 });
check('bubble engine valid', bub.valid === true && bub.kind === 'coinBubble' && bub.karat === 18);
eqClose('bubble intrinsic matches reference', bub.intrinsicEach, refIntrinsic);
eqClose('bubble amount matches reference', bub.bubbleEach, refBubble);
eqClose('bubble percent matches reference', bub.bubblePct, refBubblePct);
check('bubble engine rejects invalid price', E.coinBubble({ price: -1, coinKey: 'emami', geram18: coinG }).valid === false);
check('bubble engine count scales total', (() => {
  const b = E.coinBubble({ price: coinPrice, coinKey: 'emami', geram18: coinG, count: 3 });
  return close(b.bubbleTotal, refBubble * 3) && close(b.marketTotal, coinPrice * 3);
})());

// ---------- ۱۰) داده واقعی data/history.json ----------
const real = A.parseHistory(JSON.parse(read('data/history.json')));
check('real history parsed with >100 valid sorted points', real.length > 100 && real.every((p, i) => i === 0 || p[0] > real[i - 1][0]));
const realLast = real[real.length - 1][0];
const realAll = A.computeSeriesStats(real, { rangeKey: 'all', now: realLast });
const real7 = A.computeSeriesStats(real, { rangeKey: '7d', now: realLast });
check('real all stats ok and unlimited', realAll.ok && realAll.count === real.length && realAll.limitedByHistory === false);
check('real 7d stats limited because history is shorter than 7d', real7.ok && real7.count === real.length && real7.limitedByHistory === true);
check('real history has no >2h gaps', realAll.gaps.length === 0);
check('real history min/max reference', realAll.max.value === Math.max(...real.map(p => p[1])) && realAll.min.value === Math.min(...real.map(p => p[1])));
const realSim = A.simulateHistorical(real, { amount: 100000000, rangeKey: 'all', now: realLast, buyFeePct: 0, sellFeePct: 0 });
eqClose('real history simulation matches start/end reference', realSim.finalValue,
  100000000 * (real[real.length - 1][1] / real[0][1]));
check('real history simulation reports no gaps and valid dates', realSim.ok && realSim.gapsCount === 0 && /^\d{4}\/\d{2}\/\d{2}$/.test(A.formatJalali(realSim.startT)));

// ---------- ۱۱) قرارداد رابط، مستندات، آفلاین و CI ----------
const index = read('index.html');
const trialHtml = read('trial.html');
const chartJs = read('chart.js');
const analyticsJs = read('analytics.js');
const sw = read('sw.js');
for (const id of ['chart-title', 'chart-days', 'chart-ranges', 'goldChart', 'chart-meta', 'chart-stats', 'chart-notice', 'chart-trades',
  'yield-compare', 'yield-note', 'sim-amount', 'sim-result', 'sim-note', 'bubble-result']) {
  check('index/trial has phase 8 element: ' + id, index.includes('id="' + id + '"') && trialHtml.includes('id="' + id + '"'));
}
for (const range of ['24h', '3d', '7d', 'all']) {
  check('index/trial has chart range button: ' + range, index.includes('data-range="' + range + '"') && trialHtml.includes('data-range="' + range + '"'));
}
check('index/trial reference styles v29 and app v38', index.includes('styles.css?v=29') && trialHtml.includes('styles.css?v=29') &&
  index.includes('app.js?v=38') && trialHtml.includes('trial.js?v=16') && read('trial.js').includes("import('./app.js?v=38')"));
check('chart.js uses analytics core pure functions', ['parseHistory', 'computeSeriesStats', 'splitSegments', 'selectTradeMarkers',
  'formatJalali', 'formatTehranTime', 'setChartRange', 'initChartRangeEvents', 'getHistoryPoints'].every(fn => chartJs.includes(fn)));
check('analytics.js uses compareRanges/coinBubble/simulateHistorical', analyticsJs.includes('compareRanges') &&
  analyticsJs.includes('coinBubble') && analyticsJs.includes('simulateHistorical') && analyticsJs.includes('effectiveBuyPct') &&
  analyticsJs.includes('getHistoryPoints'));
check('analytics.js/core have no network calls', !analyticsJs.includes('fetch(') && !analyticsJs.includes('XMLHttpRequest') &&
  !coreCode.includes('fetch(') && !coreCode.includes('XMLHttpRequest') && !coreCode.includes('https://'));
check('wiring in app/render/config/sw', read('app.js').includes('initAnalytics') && read('app.js').includes('initChartRangeEvents') &&
  read('app.js').includes("'goldyab:portfolio'") && read('app.js').includes("'goldyab:range'") &&
  read('render.js').includes('renderAnalytics') && read('config.js').includes("chartRange: '7d'") &&
  sw.includes('./analytics-core.js') && sw.includes('./analytics.js') && sw.includes('app.js?v=38') &&
  sw.includes("const CACHE = 'goldyab-v65'") && sw.includes('styles.css?v=29'));
check('portfolio add button differentiated from input', index.includes('id="pf-add"') && /class="btn" id="pf-add"/.test(index));
check('CI runs phase8 and repo lists it', read('.github/workflows/test.yml').includes('phase8.test.mjs') &&
  read('repo.test.mjs').includes('phase8.test.mjs'));
check('phase 8 spec/formula/architecture docs updated', existsSync(resolve(ROOT, 'docs/specs/phase-08.md')) &&
  read('docs/formulas.md').includes('analytics-core.js') && read('docs/architecture.md').includes('analytics-core.js') &&
  read('docs/architecture.md').includes('analytics.js'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
