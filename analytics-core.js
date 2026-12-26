/* منطق خالص فاز ۸: تقویم شمسی، بازه‌ها، شکاف داده، افت، بازده، نقاط معامله و شبیه‌سازی تاریخی — بدون DOM/شبکه */
export const ANALYTICS_VERSION = 1;
export const HISTORY_MIN = 1e6;
export const HISTORY_MAX = 1e9;
export const GAP_MS = 2 * 60 * 60 * 1000; // تاریخچه عادی ساعتی است؛ فاصله بیش از ۲ ساعت شکاف است
export const TEHRAN_OFFSET_MS = 210 * 60 * 1000; // تهران UTC+3:30 (برای دوره اخیر بدون تغییر ساعت)
export const RANGES = Object.freeze([
  Object.freeze({ key: '24h', label: '۲۴ ساعت', ms: 24 * 60 * 60 * 1000 }),
  Object.freeze({ key: '3d', label: '۳ روز', ms: 3 * 24 * 60 * 60 * 1000 }),
  Object.freeze({ key: '7d', label: '۷ روز', ms: 7 * 24 * 60 * 60 * 1000 }),
  Object.freeze({ key: 'all', label: 'همه', ms: null }),
]);

export function getRange(key) {
  return RANGES.find(r => r.key === key) || RANGES[2];
}

/* ---------- تقویم شمسی (الگوریتم خالص، سازگار با jalaali) ---------- */
export function gregorianToJalali(gy, gm, gd) {
  if (![gy, gm, gd].every(Number.isFinite) || gm < 1 || gm > 12 || gd < 1 || gd > 31) return null;
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + 365 * gy + Math.trunc((gy2 + 3) / 4) - Math.trunc((gy2 + 99) / 100) +
    Math.trunc((gy2 + 399) / 400) + gd + gdm[gm - 1];
  let jy = -1595 + 33 * Math.trunc(days / 12053);
  days %= 12053;
  jy += 4 * Math.trunc(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.trunc((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let jm, jd;
  if (days < 186) {
    jm = 1 + Math.trunc(days / 31);
    jd = 1 + (days % 31);
  } else {
    jm = 7 + Math.trunc((days - 186) / 30);
    jd = 1 + ((days - 186) % 30);
  }
  return { jy, jm, jd };
}

export function jalaliToGregorian(jy, jm, jd) {
  if (![jy, jm, jd].every(Number.isFinite) || jm < 1 || jm > 12 || jd < 1 || jd > 31) return null;
  const jy2 = jy + 1595;
  const days = -355668 + 365 * jy2 + Math.trunc(jy2 / 33) * 8 + Math.trunc(((jy2 % 33) + 3) / 4) +
    jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.trunc(days / 146097);
  let rem = days % 146097;
  if (rem > 36524) {
    gy += 100 * Math.trunc(--rem / 36524);
    rem %= 36524;
    if (rem >= 365) rem++;
  }
  gy += 4 * Math.trunc(rem / 1461);
  rem %= 1461;
  if (rem > 365) {
    gy += Math.trunc((rem - 1) / 365);
    rem = (rem - 1) % 365;
  }
  let gd = rem + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const sal = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm;
  for (gm = 1; gm <= 12 && gd > sal[gm]; gm++) gd -= sal[gm];
  return { gy, gm, gd };
}

export function tehranParts(ms) {
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms + TEHRAN_OFFSET_MS);
  return {
    gy: d.getUTCFullYear(), gm: d.getUTCMonth() + 1, gd: d.getUTCDate(),
    hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(),
  };
}

export function toJalali(ms) {
  const p = tehranParts(ms);
  return p ? gregorianToJalali(p.gy, p.gm, p.gd) : null;
}

const pad2 = n => (n < 10 ? '0' : '') + n;

export function formatJalali(ms, style = 'full') {
  const j = toJalali(ms);
  if (!j) return '';
  if (style === 'md') return `${pad2(j.jm)}/${pad2(j.jd)}`;
  if (style === 'ym') return `${j.jy}/${pad2(j.jm)}`;
  return `${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`;
}

export function formatTehranTime(ms) {
  const p = tehranParts(ms);
  return p ? `${pad2(p.hour)}:${pad2(p.minute)}` : '';
}

/* ---------- داده، بازه، شکاف ---------- */
export function cleanPoints(points) {
  if (!Array.isArray(points)) return [];
  const map = new Map();
  for (const p of points) {
    if (!Array.isArray(p) || p.length < 2) continue;
    const t = Number(p[0]), v = Number(p[1]);
    if (Number.isFinite(t) && t > 0 && Number.isFinite(v) && v >= HISTORY_MIN && v <= HISTORY_MAX) map.set(t, v);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]);
}

export function parseHistory(data) {
  if (!data || !Array.isArray(data.points)) return [];
  return cleanPoints(data.points);
}

export function findGaps(points, maxGapMs = GAP_MS) {
  if (!Array.isArray(points) || points.length < 2) return [];
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const gapMs = points[i][0] - points[i - 1][0];
    if (gapMs > maxGapMs) out.push({ fromT: points[i - 1][0], toT: points[i][0], gapMs });
  }
  return out;
}

export function splitSegments(points, maxGapMs = GAP_MS) {
  if (!Array.isArray(points) || !points.length) return [];
  const segments = [[points[0]]];
  for (let i = 1; i < points.length; i++) {
    if (points[i][0] - points[i - 1][0] > maxGapMs) segments.push([points[i]]);
    else segments[segments.length - 1].push(points[i]);
  }
  return segments;
}

/**
 * انتخاب نقاط بازه با نقطه لنگر درست قبل از شروع بازه.
 * points خروجی شامل لنگر (در صورت وجود و نبود شکاف بزرگ) است تا بازده بازه دقیق باشد.
 */
export function filterRange(points, rangeKey = '7d', now = Date.now(), gapMs = GAP_MS) {
  const clean = cleanPoints(points);
  const range = getRange(rangeKey);
  const requestedEnd = Number.isFinite(now) ? now : Date.now();
  const availableFrom = clean.length ? clean[0][0] : null;
  const availableTo = clean.length ? clean[clean.length - 1][0] : null;
  const base = {
    rangeKey: range.key, label: range.label, requestedStart: null, requestedEnd,
    availableFrom, availableTo, windowFrom: null, windowTo: null,
    limitedByHistory: false, gapMs,
  };
  if (!clean.length) return { ...base, ok: false, error: 'no_data', points: [], gaps: [], baseline: null };
  const upto = clean.filter(p => p[0] <= requestedEnd);
  if (!upto.length) return { ...base, ok: false, error: 'no_data', points: [], gaps: [], baseline: null, limitedByHistory: true };

  if (range.ms == null) {
    const pts = upto.slice();
    return {
      ...base, ok: true, requestedStart: availableFrom, points: pts, gaps: findGaps(pts, gapMs),
      baseline: pts[0], windowFrom: pts[0][0], windowTo: pts[pts.length - 1][0], limitedByHistory: false,
    };
  }

  const requestedStart = requestedEnd - range.ms;
  const before = upto.filter(p => p[0] < requestedStart);
  const inside = upto.filter(p => p[0] >= requestedStart);
  if (!inside.length) {
    return { ...base, ok: false, error: 'no_data', requestedStart, points: [], gaps: [], baseline: null, limitedByHistory: true };
  }
  const rawAnchor = before.length ? before[before.length - 1] : null;
  const anchorUsable = !!rawAnchor && (inside[0][0] - rawAnchor[0]) <= gapMs;
  const baseline = anchorUsable ? rawAnchor : inside[0];
  const pts = anchorUsable ? [rawAnchor, ...inside] : inside.slice();
  const endsEarly = (requestedEnd - pts[pts.length - 1][0]) > gapMs;
  const limitedByHistory = !anchorUsable || endsEarly;
  return {
    ...base, ok: true, requestedStart, points: pts, gaps: findGaps(pts, gapMs), baseline,
    windowFrom: pts[0][0], windowTo: pts[pts.length - 1][0], limitedByHistory,
  };
}

/* ---------- آمار و افت ---------- */
export function computeDrawdown(points) {
  const empty = {
    maxDrawdownPct: 0, maxDrawdownAbs: 0, peakT: null, peakValue: null, troughT: null, troughValue: null,
    currentDrawdownPct: 0, highT: null, highValue: null,
  };
  if (!Array.isArray(points) || !points.length) return empty;
  let high = points[0];
  let peak = points[0], trough = points[0];
  let maxPct = 0, maxAbs = 0;
  for (const p of points) {
    if (p[1] > high[1]) high = p;
    const abs = high[1] - p[1];
    const pct = high[1] > 0 ? (abs / high[1]) * 100 : 0;
    if (pct > maxPct) {
      maxPct = pct; maxAbs = abs;
      peak = high; trough = p;
    }
  }
  const last = points[points.length - 1];
  const currentAbs = high[1] - last[1];
  const currentPct = high[1] > 0 ? (currentAbs / high[1]) * 100 : 0;
  return {
    maxDrawdownPct: maxPct, maxDrawdownAbs: maxAbs,
    peakT: peak[0], peakValue: peak[1], troughT: trough[0], troughValue: trough[1],
    currentDrawdownPct: currentPct, highT: high[0], highValue: high[1],
  };
}

export function computeSeriesStats(points, { rangeKey = '7d', now = Date.now(), gapMs = GAP_MS } = {}) {
  const filtered = filterRange(points, rangeKey, now, gapMs);
  if (!filtered.ok) return { ...filtered, count: 0 };
  const pts = filtered.points;
  const first = pts[0], last = pts[pts.length - 1];
  let min = pts[0], max = pts[0];
  for (const p of pts) {
    if (p[1] < min[1]) min = p;
    if (p[1] > max[1]) max = p;
  }
  const changeAbs = last[1] - first[1];
  const changePct = first[1] > 0 ? (changeAbs / first[1]) * 100 : 0;
  const drawdown = computeDrawdown(pts);
  const gaps = findGaps(pts, gapMs);
  return {
    ...filtered,
    ok: true,
    count: pts.length,
    from: first[0], to: last[0],
    firstPrice: first[1], lastPrice: last[1],
    changeAbs, changePct,
    min: { t: min[0], value: min[1] },
    max: { t: max[0], value: max[1] },
    drawdown,
    gaps,
    segments: splitSegments(pts, gapMs),
  };
}

/* ---------- مقایسه بازده ---------- */
export function yieldComparison(points, { rangeKey = '7d', now = Date.now(), buyCostPct = 0, sellFeePct = 0, gapMs = GAP_MS } = {}) {
  const buy = Number(buyCostPct), sell = Number(sellFeePct);
  if (!Number.isFinite(buy) || buy < 0 || buy > 100 || !Number.isFinite(sell) || sell < 0 || sell > 100) {
    return { ok: false, error: 'invalid_cost', rangeKey: getRange(rangeKey).key };
  }
  const stats = computeSeriesStats(points, { rangeKey, now, gapMs });
  if (!stats.ok) return { ok: false, error: stats.error, rangeKey: stats.rangeKey, limitedByHistory: stats.limitedByHistory };
  if (stats.count < 2) {
    return { ok: false, error: 'insufficient_data', rangeKey: stats.rangeKey, limitedByHistory: stats.limitedByHistory, gaps: stats.gaps };
  }
  const start = stats.firstPrice, end = stats.lastPrice;
  const grossPct = start > 0 ? ((end - start) / start) * 100 : 0;
  const netPct = start > 0 ? ((end * (1 - sell / 100)) / (start * (1 + buy / 100)) - 1) * 100 : 0;
  return {
    ok: true, rangeKey: stats.rangeKey, label: stats.label,
    startPrice: start, endPrice: end,
    grossPct, netPct, costDragPct: grossPct - netPct,
    buyCostPct: buy, sellFeePct: sell,
    from: stats.from, to: stats.to,
    limitedByHistory: stats.limitedByHistory, gaps: stats.gaps, pointsCount: stats.count,
  };
}

export function compareRanges(points, { now = Date.now(), buyCostPct = 0, sellFeePct = 0, gapMs = GAP_MS } = {}) {
  return RANGES.map(range => yieldComparison(points, { rangeKey: range.key, now, buyCostPct, sellFeePct, gapMs }));
}

/* ---------- نقاط معامله ---------- */
export function selectTradeMarkers(transactions, { portfolioId, from = -Infinity, to = Infinity } = {}) {
  if (!Array.isArray(transactions) || portfolioId == null) return [];
  const out = [];
  for (const tx of transactions) {
    if (!tx || (tx.type !== 'buy' && tx.type !== 'sell')) continue;
    if (tx.portfolioId !== portfolioId) continue;
    const at = Number(tx.at), weight = Number(tx.weight), price = Number(tx.pricePerGram);
    if (!Number.isFinite(at) || at < from || at > to) continue;
    if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(price) || price <= 0) continue;
    out.push({
      id: tx.id, type: tx.type, at, weight, pricePerGram: price,
      value: weight * price, fee: Number.isFinite(Number(tx.fee)) ? Number(tx.fee) : 0,
      invoiceNo: tx.invoiceNo || '', note: tx.note || '',
    });
  }
  out.sort((a, b) => a.at - b.at || String(a.id).localeCompare(String(b.id)));
  return out;
}

/* ---------- شبیه‌سازی تاریخی ---------- */
export function simulateHistorical(points, {
  amount, rangeKey = '7d', now = Date.now(), buyFeePct = 0, sellFeePct = 0, gapMs = GAP_MS,
} = {}) {
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0 || amt > 1e18) return { ok: false, error: 'invalid_amount', rangeKey: getRange(rangeKey).key };
  const buy = Number(buyFeePct), sell = Number(sellFeePct);
  if (!Number.isFinite(buy) || buy < 0 || buy > 100 || !Number.isFinite(sell) || sell < 0 || sell > 100) {
    return { ok: false, error: 'invalid_fee', rangeKey: getRange(rangeKey).key };
  }
  const stats = computeSeriesStats(points, { rangeKey, now, gapMs });
  if (!stats.ok) return { ok: false, error: stats.error, rangeKey: stats.rangeKey };
  if (stats.count < 2) {
    return {
      ok: false, error: 'insufficient_data', rangeKey: stats.rangeKey,
      limitedByHistory: stats.limitedByHistory, gaps: stats.gaps, availableFrom: stats.availableFrom, availableTo: stats.availableTo,
    };
  }
  const startPrice = stats.firstPrice, endPrice = stats.lastPrice;
  const grams = amt / (startPrice * (1 + buy / 100));
  const buyValue = grams * startPrice;
  const buyFee = amt - buyValue;
  const grossEnd = grams * endPrice;
  const sellFee = grossEnd * (sell / 100);
  const finalValue = grossEnd - sellFee;
  const profit = finalValue - amt;
  return {
    ok: true, rangeKey: stats.rangeKey, label: stats.label, amount: amt,
    buyFeePct: buy, sellFeePct: sell,
    startT: stats.from, startPrice, endT: stats.to, endPrice,
    grams, buyFee, sellFee, finalValue, profit,
    returnPct: amt > 0 ? (profit / amt) * 100 : 0,
    grossReturnPct: startPrice > 0 ? ((endPrice - startPrice) / startPrice) * 100 : 0,
    limitedByHistory: stats.limitedByHistory, gaps: stats.gaps, gapsCount: stats.gaps.length,
    availableFrom: stats.availableFrom, availableTo: stats.availableTo,
    requestedStart: stats.requestedStart, requestedEnd: stats.requestedEnd, pointsCount: stats.count,
  };
}
