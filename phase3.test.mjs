/* تست فاز ۳: تازگی/اعتبارسنجی، هشدار، مقایسه موازی، API PHP/MariaDB و هماهنگی JS/PHP/Java — Node */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareSnapshots, summarizeLog, tehranDate, SYMBOLS, COMPARE_FIELDS } from './scripts/compare-rates-core.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(resolve(ROOT, p), 'utf8').replace(/^\uFEFF/, '');
const F = await import('data:text/javascript;base64,' + Buffer.from(read('freshness-core.js')).toString('base64'));

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}
function close(a, b, eps = 1e-9) { return Number.isFinite(a) && Math.abs(a - b) <= eps; }
function evalNum(expr) {
  const cleaned = String(expr).replace(/(\d)[lLdDfF]\b/g, '$1').trim();
  if (!/^[0-9eE.+*()\-\s]+$/.test(cleaned)) return NaN;
  try { return Function('"use strict";return (' + cleaned + ');')(); } catch { return NaN; }
}

/* ---------- ۱) freshness-core ---------- */
check('freshness constants', F.FRESHNESS.MAX_FUTURE_MS === 600000 &&
  F.FRESHNESS.RATES_ACCEPT_MS === 43200000 && F.FRESHNESS.ALERT_MAX_AGE_MS === 3600000);
const now = 1800000000000;
check('future boundary accepted', F.isAcceptableTime(now + 10 * 60000, now));
check('future beyond boundary rejected', !F.isAcceptableTime(now + 10 * 60000 + 1, now));
check('12h boundary accepted', F.isAcceptableTime(now - 12 * 3600000, now));
check('older than 12h rejected', !F.isAcceptableTime(now - 12 * 3600000 - 1, now));
check('alert freshness 60m boundary', F.isAlertFresh(now - 60 * 60000, now));
check('alert freshness stale after 60m', !F.isAlertFresh(now - 60 * 60000 - 1, now));
check('invalid timestamp rejected', !F.isAcceptableTime(NaN, now) && !F.isAlertFresh(-1, now));

const ranges = [
  ['gold18', 1e6, 1e9], ['mithqal', 1e6, 1e10], ['usd', 1e5, 1e7], ['usd_buy', 1e5, 1e7],
  ['eur', 1e5, 1e7], ['gbp', 1e5, 1e7], ['aed', 1e4, 1e7], ['coin_emami', 1e6, 1e11],
  ['coin_emami_buy', 1e6, 1e11], ['coin_bahar', 1e6, 1e11], ['coin_bahar_buy', 1e6, 1e11],
  ['coin_half', 1e6, 1e11], ['coin_half_buy', 1e6, 1e11], ['coin_quarter', 1e6, 1e11],
  ['coin_quarter_buy', 1e6, 1e11], ['coin_gram', 1e6, 1e11], ['coin_gram_buy', 1e6, 1e11],
  ['usdt', 1e4, 1e7],
];
check('RANGES keys complete', Object.keys(F.RANGES).length === ranges.length &&
  ranges.every(([k]) => Array.isArray(F.RANGES[k])));
check('range boundary checks', ranges.every(([k, lo, hi]) =>
  F.validInRange(lo, k) && F.validInRange(hi, k) && !F.validInRange(lo - 1, k) && !F.validInRange(hi + 1, k) && !F.validInRange(NaN, k)));

const prev = { at: now - 120000, geram18: 24800000 };
check('replace live when no previous', F.shouldReplaceLive(null, prev));
check('replace live when newer', F.shouldReplaceLive(prev, { at: now - 60000, geram18: 24810000 }));
check('replace live when equal time', F.shouldReplaceLive(prev, { at: prev.at, geram18: 24810000 }));
check('reject older live', !F.shouldReplaceLive(prev, { at: prev.at - 1, geram18: 24810000 }));
check('reject invalid next live', !F.shouldReplaceLive(prev, { at: now, geram18: 10 }) &&
  !F.shouldReplaceLive(null, { at: now, geram18: 1e12 }) && !F.shouldReplaceLive(prev, { at: NaN, geram18: 24810000 }));

const goldLive = { at: now - 30 * 60000, geram18: 24846000, coinEmami: 253000000, coinAt: now - 30 * 60000 };
check('alert fresh gold', F.isAlertPriceFresh(goldLive, 'gold', now));
check('alert fresh coin fallback timestamp', F.isAlertPriceFresh(goldLive, 'coin', now));
check('alert stale gold skipped', !F.isAlertPriceFresh({ ...goldLive, at: now - 61 * 60000 }, 'gold', now));
check('alert stale coin skipped even if gold fresh', !F.isAlertPriceFresh({ ...goldLive, coinAt: now - 61 * 60000 }, 'coin', now));
check('alert primary coin uses bbCoins.at', F.isAlertPriceFresh({ ...goldLive, bbCoins: { at: now - 5 * 60000 } }, 'coin', now) &&
  !F.isAlertPriceFresh({ ...goldLive, bbCoins: { at: now - 61 * 60000 } }, 'coin', now));
check('alert invalid price skipped', !F.isAlertPriceFresh({ ...goldLive, geram18: 5 }, 'gold', now) &&
  !F.isAlertPriceFresh({ ...goldLive, coinEmami: 5 }, 'coin', now));
check('alert unknown key false', !F.isAlertPriceFresh(goldLive, 'other', now));

/* ---------- ۲) مقایسه موازی ---------- */
const t0 = Date.parse('2026-01-01T12:00:00.000Z');
const raw = {
  fetchedAt: '2026-01-01T12:00:00.000Z',
  gold18: 24846000,
  usd: { sell: 95000, buy: 94500 },
  emami: { sell: 253000000, buy: 252000000 },
};
const entry = (value, extra = {}) => ({ symbol: 'x', title: 'x', unit: 'toman', value, source: 'primary',
  sourceTime: t0, fetchedAt: t0 + 1000, prevValue: null, change: null, changePct: null, stale: false, alertFresh: true, ...extra });
const api = {
  apiVersion: 'v1', generatedAt: t0 + 2000, market: { closed: false, reason: null },
  rates: { gold18: entry(24846000), usd: entry(95000), coin_emami: entry(253000000) },
};
const subset = ['gold18', 'usd', 'coin_emami'];
const matched = compareSnapshots(raw, api, { now: t0 + 3000, symbols: subset });
check('comparison matched ok', matched.ok && matched.passed === 3 && matched.failed === 0 && matched.versionOk);
check('comparison report has date and api version', matched.date === '2026-01-01' && matched.apiVersion === 'v1' && matched.symbolsChecked === 3);
const changedApi = JSON.parse(JSON.stringify(api));
changedApi.rates.gold18.value = 24900000;
const mismatch = compareSnapshots(raw, changedApi, { now: t0 + 3000, symbols: subset });
const goldCheck = mismatch.checks.find(c => c.symbol === 'gold18');
check('comparison detects value mismatch', !mismatch.ok && goldCheck && !goldCheck.ok && goldCheck.reasons.includes('value_mismatch') &&
  goldCheck.diff === 54000 && close(goldCheck.diffPct, 54000 / 24846000 * 100, 1e-9));
const withinTol = compareSnapshots(raw, changedApi, { now: t0 + 3000, symbols: ['gold18'], toleranceAbs: 60000 });
check('comparison respects tolerance', withinTol.ok === true);
const missingApi = JSON.parse(JSON.stringify(api));
delete missingApi.rates.usd;
const missCheck = compareSnapshots(raw, missingApi, { now: t0 + 3000, symbols: subset });
const usdCheck = missCheck.checks.find(c => c.symbol === 'usd');
check('comparison detects missing api rate', !missCheck.ok && usdCheck.reasons.includes('missing_api') && !usdCheck.ok);
const badMeta = JSON.parse(JSON.stringify(api));
badMeta.rates.gold18.unit = 'rial'; badMeta.rates.gold18.source = ''; badMeta.rates.gold18.sourceTime = t0 - 120000;
const metaCheck = compareSnapshots(raw, badMeta, { now: t0 + 3000, symbols: ['gold18'] });
const m0 = metaCheck.checks[0];
check('comparison validates unit/source/time', !metaCheck.ok && m0.reasons.includes('bad_unit') &&
  m0.reasons.includes('missing_source') && m0.reasons.includes('time_mismatch'));
const versionMismatch = compareSnapshots(raw, { ...api, apiVersion: 'v2' }, { now: t0 + 3000, symbols: subset });
check('comparison checks api version', !versionMismatch.ok && versionMismatch.versionOk === false);
check('comparison map covers 17 assets', SYMBOLS.length === 17 && Object.keys(COMPARE_FIELDS).length === 17);
check('Tehran date crosses midnight correctly', tehranDate(Date.UTC(2026, 0, 1, 20, 30)) === '2026-01-02' &&
  tehranDate(Date.UTC(2026, 0, 1, 20, 0)) === '2026-01-01');

function datePlus(date, n) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const days14 = Array.from({ length: 14 }, (_, i) => ({ date: datePlus('2026-01-01', i), ok: true }));
const sum14 = summarizeLog(days14, { minDays: 14 });
check('summary accepts 14 consecutive healthy days', sum14.ready && sum14.consecutiveHealthyDays === 14 && sum14.healthyDays === 14);
const sum13 = summarizeLog(days14.slice(0, 13), { minDays: 14 });
check('summary rejects 13 healthy days', !sum13.ready && sum13.consecutiveHealthyDays === 13);
const failedLast = [...days14.slice(0, 13), { date: datePlus('2026-01-01', 13), ok: false }];
const sumFail = summarizeLog(failedLast, { minDays: 14 });
check('summary resets streak on failed day', !sumFail.ready && sumFail.consecutiveHealthyDays === 0);
const gap = days14.filter((_, i) => i !== 7);
const sumGap = summarizeLog(gap, { minDays: 14 });
check('summary breaks streak on missing day', !sumGap.ready && sumGap.consecutiveHealthyDays === 6);
const mixed = [...days14.slice(0, 13), { date: datePlus('2026-01-01', 13), ok: true }, { date: datePlus('2026-01-01', 13), ok: false }];
const sumMixed = summarizeLog(mixed, { minDays: 14 });
check('summary day with any failure is unhealthy', !sumMixed.ready && sumMixed.consecutiveHealthyDays === 0);
const sumEmpty = summarizeLog([], { minDays: 14 });
check('summary empty log not ready', !sumEmpty.ready && sumEmpty.totalRecords === 0 && sumEmpty.healthyDays === 0);

/* ---------- ۳) هماهنگی ثابت‌ها و طرح PHP/Java/schema ---------- */
const freshnessPhp = read('server/api/lib/freshness.php');
const freshnessJava = read('twa/native/Freshness.java');
const schema = read('server/api/schema.sql');
const phpConst = name => Number((new RegExp('const ' + name + ' = (\\d+);').exec(freshnessPhp) || [])[1]);
check('PHP freshness constants match JS', phpConst('GOLDYAB_MAX_FUTURE_MS') === F.FRESHNESS.MAX_FUTURE_MS &&
  phpConst('GOLDYAB_RATES_ACCEPT_MS') === F.FRESHNESS.RATES_ACCEPT_MS &&
  phpConst('GOLDYAB_ALERT_MAX_AGE_MS') === F.FRESHNESS.ALERT_MAX_AGE_MS);
const javaNum = name => evalNum((new RegExp('static final long ' + name + ' = ([^;]+);').exec(freshnessJava) || [])[1]);
check('Java freshness constants match JS', javaNum('MAX_FUTURE_MS') === F.FRESHNESS.MAX_FUTURE_MS &&
  javaNum('RATES_ACCEPT_MS') === F.FRESHNESS.RATES_ACCEPT_MS &&
  javaNum('ALERT_MAX_AGE_MS') === F.FRESHNESS.ALERT_MAX_AGE_MS);

const phpRules = {};
for (const m of freshnessPhp.matchAll(/'([a-z0-9_]+)' => \['title' => '[^']*', 'unit' => 'toman', 'min' => ([^,]+), 'max' => ([^,]+)/g)) {
  phpRules[m[1]] = { min: Number(m[2]), max: Number(m[3]) };
}
const assetRanges = ranges.filter(([k]) => k !== 'usdt');
check('PHP rules cover all JS asset RANGES with equal bounds', Object.keys(phpRules).length === assetRanges.length &&
  assetRanges.every(([k, lo, hi]) => phpRules[k] && phpRules[k].min === lo && phpRules[k].max === hi),
  JSON.stringify(Object.keys(phpRules)));
const schemaAssets = {};
for (const m of schema.matchAll(/^\s*\('([a-z0-9_]+)',\s*'[^']*',\s*'toman',\s*(\d+),\s*(\d+),/gm)) {
  schemaAssets[m[1]] = { min: Number(m[2]), max: Number(m[3]) };
}
check('schema assets cover all JS asset RANGES with equal bounds', Object.keys(schemaAssets).length === assetRanges.length &&
  assetRanges.every(([k, lo, hi]) => schemaAssets[k] && schemaAssets[k].min === lo && schemaAssets[k].max === hi),
  JSON.stringify(Object.keys(schemaAssets)));
const javaRange = (name) => evalNum((new RegExp('static final double ' + name + ' = ([^;]+);').exec(freshnessJava) || [])[1]);
check('Java ranges match JS key ranges',
  javaRange('GOLD18_MIN') === F.RANGES.gold18[0] && javaRange('GOLD18_MAX') === F.RANGES.gold18[1] &&
  javaRange('MITHQAL_MIN') === F.RANGES.mithqal[0] && javaRange('MITHQAL_MAX') === F.RANGES.mithqal[1] &&
  javaRange('USD_MIN') === F.RANGES.usd[0] && javaRange('USD_MAX') === F.RANGES.usd[1] &&
  javaRange('EUR_MIN') === F.RANGES.eur[0] && javaRange('EUR_MAX') === F.RANGES.eur[1] &&
  javaRange('GBP_MIN') === F.RANGES.gbp[0] && javaRange('GBP_MAX') === F.RANGES.gbp[1] &&
  javaRange('AED_MIN') === F.RANGES.aed[0] && javaRange('AED_MAX') === F.RANGES.aed[1] &&
  javaRange('COIN_MIN') === F.RANGES.coin_emami[0] && javaRange('COIN_MAX') === F.RANGES.coin_emami[1]);

for (const table of ['rate_sources', 'assets', 'rates', 'rate_history', 'ingest_runs', 'market_holidays', 'market_status']) {
  check('schema defines table ' + table, new RegExp('CREATE TABLE IF NOT EXISTS ' + table + '\\b').test(schema));
}
check('schema seeds sources', ['primary', 'backup-a', 'backup-b'].every(s => schema.includes("'" + s + "'")));
check('schema tracks per-asset time/source/prev', ['source_time', 'fetched_at', 'prev_value', 'prev_at', 'bucket_hour'].every(c => schema.includes(c)));

for (const file of ['server/api/lib/bootstrap.php', 'server/api/lib/freshness.php', 'server/api/lib/market.php',
  'server/api/lib/ingest-lib.php', 'server/api/migrate.php', 'server/api/ingest.php', 'server/api/market.php',
  'server/api/v1/rates.php', 'server/api/v1/history.php', 'server/api/v1/health.php', 'server/api/tests/pure-test.php',
  'server/api/README.md', 'server/api/config.example.php', 'server/api/lib/.htaccess', 'server/api/tests/.htaccess', 'docs/specs/phase-03.md',
  'docs/phase-03-parallel-comparison.md', 'scripts/compare-rates.mjs', 'scripts/compare-rates-core.mjs']) {
  check('file exists: ' + file, existsSync(resolve(ROOT, file)));
}
const bootstrap = read('server/api/lib/bootstrap.php');
const ratesPhp = read('server/api/v1/rates.php');
const historyPhp = read('server/api/v1/history.php');
const ingestPhp = read('server/api/ingest.php');
const ingestLib = read('server/api/lib/ingest-lib.php');
const migratePhp = read('server/api/migrate.php');
const marketPhp = read('server/api/market.php');
check('API uses PDO prepared/exception mode', bootstrap.includes('PDO::ERRMODE_EXCEPTION') && bootstrap.includes('PDO::ATTR_EMULATE_PREPARES => false') &&
  !/localhost.*root/i.test(bootstrap));
check('API cache headers and ETag implemented', bootstrap.includes('Cache-Control: public, max-age=') &&
  bootstrap.includes("header('ETag: '") && bootstrap.includes('HTTP_IF_NONE_MATCH') && bootstrap.includes('http_response_code(304)'));
check('API CORS limited to app origin via env', bootstrap.includes('GOLDYAB_ALLOWED_ORIGINS') &&
  bootstrap.includes('https://kevinmehr1980-glitch.github.io'));
check('API supports DirectAdmin config file outside public_html', bootstrap.includes('function goldyab_config()') &&
  bootstrap.includes('goldyab-api-config.php') && bootstrap.includes('GOLDYAB_CONFIG_FILE') &&
  read('server/api/config.example.php').includes("'dsn' =>") &&
  read('server/api/README.md').includes('DirectAdmin'));
const healthPhp = read('server/api/v1/health.php');
check('API endpoints return fixed error codes and log details server-side',
  ratesPhp.includes('error_log(') && historyPhp.includes('error_log(') && healthPhp.includes('error_log(') &&
  ratesPhp.includes("goldyab_error(503, 'rates_unavailable')") && historyPhp.includes("goldyab_error(503, 'history_unavailable')") &&
  healthPhp.includes("'db' => 'unavailable'") && !ratesPhp.includes('send_json($error') &&
  !historyPhp.includes('send_json($error') && !healthPhp.includes('send_json($error'));
check('rates endpoint exposes per-asset metadata and freshness', ['apiVersion', 'sourceTime', 'fetchedAt', 'change', 'changePct', 'stale', 'alertFresh', 'unit'].every(k => ratesPhp.includes(k)) &&
  ratesPhp.includes('goldyab_require_method') && ratesPhp.includes('goldyab_send_json') && ratesPhp.includes('(object) $rates'));
check('history endpoint bounds hours and returns ms/value points', historyPhp.includes('$hours < 1 || $hours > 720') &&
  historyPhp.includes('[(int) $row[\'observed_at\'], (float) $row[\'value\']]') && historyPhp.includes("'apiVersion' => 'v1'"));
check('ingest rejects invalid without overwriting and uses transaction/lock', ingestLib.includes('FOR UPDATE') &&
  ingestLib.includes('older_than_current') && ingestLib.includes('out_of_range') &&
  ingestLib.includes('stale_or_future_time') && ingestLib.includes('beginTransaction') && ingestLib.includes('rate_history') &&
  ingestLib.includes('ingest_runs') && ingestLib.includes('ON DUPLICATE KEY UPDATE'));
check('ingest requires CLI or token and limits body', ingestPhp.includes('goldyab_require_admin') &&
  ingestPhp.includes('GOLDYAB_HISTORY_DAYS') && bootstrap.includes('GOLDYAB_INGEST_TOKEN') && bootstrap.includes('hash_equals'));
check('migrate and market scripts are CLI-only', migratePhp.includes('goldyab_is_cli') && marketPhp.includes('goldyab_is_cli') &&
  marketPhp.includes('add-holiday') && marketPhp.includes('remove-holiday') && marketPhp.includes('close') && marketPhp.includes('open'));
check('PHP time parser keeps milliseconds', freshnessPhp.includes("format('v')") && !freshnessPhp.includes('* 0;'));

const alertJava = read('twa/native/PriceAlertJobService.java');
check('Android alert service reads primary rates.json and shared freshness', alertJava.includes('main/data/rates.json') &&
  alertJava.includes('Freshness.isAcceptableTime') && alertJava.includes('Freshness.isAlertFresh') &&
  alertJava.includes('Freshness.validNumber') && !alertJava.includes('YEARS_2020'));
check('Android alert skips stale items without clearing fired', alertJava.includes('!Freshness.isAlertFresh(at, now)') &&
  alertJava.indexOf('!Freshness.isAlertFresh') < alertJava.indexOf('boolean hit ='));
const compareDoc = read('docs/phase-03-parallel-comparison.md');
check('parallel comparison doc records day count and acceptance rule', (compareDoc.includes('۱ روز') || compareDoc.includes('۰ روز')) &&
  compareDoc.includes('consecutiveHealthyDays >= 14') && compareDoc.includes('قطع نمی‌شود'));
check('CI includes phase3 test and PHP checks', (() => {
  const wf = read('.github/workflows/test.yml');
  return wf.includes('phase3.test.mjs') && wf.includes('pure-test.php') && wf.includes('php -l');
})());

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
