/* هسته مقایسه موازی فایل نرخ فعلی با API نسخه‌دار — بدون شبکه و قابل تست */

export const API_VERSION = 'v1';

export const COMPARE_FIELDS = Object.freeze({
  gold18: r => r.gold18,
  mithqal: r => r.mithqal,
  usd: r => r.usd && r.usd.sell,
  usd_buy: r => r.usd && r.usd.buy,
  eur: r => r.eur,
  gbp: r => r.gbp,
  aed: r => r.aed,
  coin_emami: r => r.emami && r.emami.sell,
  coin_emami_buy: r => r.emami && r.emami.buy,
  coin_bahar: r => r.bahar && r.bahar.sell,
  coin_bahar_buy: r => r.bahar && r.bahar.buy,
  coin_half: r => r.half && r.half.sell,
  coin_half_buy: r => r.half && r.half.buy,
  coin_quarter: r => r.quarter && r.quarter.sell,
  coin_quarter_buy: r => r.quarter && r.quarter.buy,
  coin_gram: r => r.gram && r.gram.sell,
  coin_gram_buy: r => r.gram && r.gram.buy,
});

export const SYMBOLS = Object.freeze(Object.keys(COMPARE_FIELDS));

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function tehranDate(ms) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(ms));
  const get = type => parts.find(p => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * مقایسه خروجی data/rates.json (فرمت فعلی اپ) با پاسخ GET /v1/rates.php
 * گزینه‌ها: now, toleranceAbs (پیش‌فرض 0.5 تومان), tolerancePct (پیش‌فرض 0),
 * maxTimeDiffMs (پیش‌فرض 60000), symbols (زیرمجموعه اختیاری)
 */
export function compareSnapshots(rawRates, apiResponse, options = {}) {
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const toleranceAbs = Number.isFinite(options.toleranceAbs) ? options.toleranceAbs : 0.5;
  const tolerancePct = Number.isFinite(options.tolerancePct) ? options.tolerancePct : 0;
  const maxTimeDiffMs = Number.isFinite(options.maxTimeDiffMs) ? options.maxTimeDiffMs : 60000;
  const symbols = Array.isArray(options.symbols) && options.symbols.length ? options.symbols : SYMBOLS;

  if (!rawRates || typeof rawRates !== 'object') throw new Error('invalid raw rates payload');
  if (!apiResponse || typeof apiResponse !== 'object') throw new Error('invalid api payload');

  const apiRates = apiResponse.rates && typeof apiResponse.rates === 'object' ? apiResponse.rates : {};
  const rawFetchedAt = Date.parse(rawRates.fetchedAt);
  const checks = [];
  let passed = 0;
  let failed = 0;

  for (const symbol of symbols) {
    const extract = COMPARE_FIELDS[symbol];
    if (!extract) throw new Error('unknown compare symbol: ' + symbol);
    const rawValue = num(extract(rawRates));
    const entry = apiRates[symbol] && typeof apiRates[symbol] === 'object' ? apiRates[symbol] : null;
    const apiValue = entry ? num(entry.value) : null;
    const reasons = [];
    let diff = null;
    let diffPct = null;

    if (rawValue == null) reasons.push('missing_primary');
    if (apiValue == null) reasons.push('missing_api');
    if (rawValue != null && apiValue != null) {
      diff = apiValue - rawValue;
      diffPct = rawValue !== 0 ? (diff / rawValue) * 100 : null;
      const allowed = Math.max(toleranceAbs, Math.abs(rawValue) * tolerancePct / 100);
      if (Math.abs(diff) > allowed) reasons.push('value_mismatch');
    }
    if (entry) {
      if (entry.unit !== 'toman') reasons.push('bad_unit');
      if (!entry.source) reasons.push('missing_source');
      if (Number.isFinite(rawFetchedAt)) {
        const apiTime = num(entry.sourceTime);
        if (apiTime == null || Math.abs(apiTime - rawFetchedAt) > maxTimeDiffMs) reasons.push('time_mismatch');
      }
    }
    const ok = reasons.length === 0;
    if (ok) passed++; else failed++;
    checks.push({
      symbol,
      raw: rawValue,
      api: apiValue,
      diff,
      diffPct,
      ok,
      reasons,
      rawAt: Number.isFinite(rawFetchedAt) ? rawFetchedAt : null,
      apiSourceTime: entry ? num(entry.sourceTime) : null,
      apiFetchedAt: entry ? num(entry.fetchedAt) : null,
      apiStale: entry ? entry.stale === true : null,
      apiAlertFresh: entry ? entry.alertFresh === true : null,
      source: entry ? entry.source ?? null : null,
      unit: entry ? entry.unit ?? null : null,
    });
  }

  const versionOk = apiResponse.apiVersion === API_VERSION;
  if (!versionOk) failed++;
  return {
    comparedAt: now,
    date: tehranDate(now),
    ok: versionOk && failed === 0,
    apiVersion: apiResponse.apiVersion ?? null,
    versionOk,
    rawFetchedAt: Number.isFinite(rawFetchedAt) ? rawFetchedAt : null,
    apiGeneratedAt: num(apiResponse.generatedAt),
    market: apiResponse.market ?? null,
    symbolsChecked: symbols.length,
    passed,
    failed,
    checks,
  };
}

/** خلاصه JSONL لاگ برای سنجش روزهای سالم و رسیدن به حداقل روزهای پیوسته */
export function summarizeLog(records, options = {}) {
  const minDays = Number.isFinite(options.minDays) ? options.minDays : 14;
  const byDate = new Map();
  for (const record of records) {
    if (!record || typeof record !== 'object') continue;
    let date = typeof record.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(record.date)
      ? record.date : null;
    if (!date && Number.isFinite(record.comparedAt)) date = tehranDate(record.comparedAt);
    if (!date) continue;
    const day = byDate.get(date) || { date, total: 0, healthyOk: 0, failed: 0 };
    day.total++;
    if (record.ok === true) day.healthyOk++; else day.failed++;
    byDate.set(date, day);
  }
  const days = [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(d => ({ date: d.date, total: d.total, ok: d.failed === 0 && d.healthyOk > 0, failed: d.failed }));
  const healthyDays = days.filter(d => d.ok).length;
  const latest = days.length ? days[days.length - 1] : null;
  let consecutive = 0;
  if (latest && latest.ok) {
    let cursor = new Date(latest.date + 'T00:00:00Z');
    for (let i = days.length - 1; i >= 0; i--) {
      const key = cursor.toISOString().slice(0, 10);
      if (days[i].date !== key || !days[i].ok) break;
      consecutive++;
      cursor = new Date(cursor.getTime() - 86400000);
    }
  }
  return {
    minDays,
    totalRecords: records.filter(r => r && typeof r === 'object').length,
    days,
    healthyDays,
    consecutiveHealthyDays: consecutive,
    latestDate: latest ? latest.date : null,
    ready: consecutive >= minDays,
  };
}
