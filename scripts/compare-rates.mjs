#!/usr/bin/env node
/*
 * مقایسه موازی فایل نرخ فعلی با API نسخه‌دار — بدون تغییر مسیر داده اپ
 * نمونه:
 *   node scripts/compare-rates.mjs --api=https://example.com/goldyab-api/v1/rates.php \
 *     --log=docs/phase-03-comparison-log.jsonl
 *   node scripts/compare-rates.mjs --summary --log=docs/phase-03-comparison-log.jsonl
 */
import { readFile, appendFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { compareSnapshots, summarizeLog } from './compare-rates-core.mjs';

const DEFAULT_RAW = 'https://raw.githubusercontent.com/kevinmehr1980-glitch/gold-app/main/data/rates.json';
const args = process.argv.slice(2);
function arg(name, fallback = null) {
  const prefix = '--' + name + '=';
  const found = args.find(a => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}
function hasFlag(name) { return args.includes('--' + name); }
function numberArg(name, fallback) {
  const raw = arg(name);
  if (raw == null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error('invalid --' + name + ': ' + raw);
  return n;
}

const logPath = arg('log', 'docs/phase-03-comparison-log.jsonl');
const minDays = numberArg('min-days', 14);

if (hasFlag('help')) {
  console.log(`Usage:
  node scripts/compare-rates.mjs --api=<URL> [--raw=<URL>] [--log=<path>] [--no-save]
  node scripts/compare-rates.mjs --summary [--log=<path>] [--min-days=14]

Options:
  --api=URL             آدرس GET /v1/rates.php (یا متغیر محیطی GOLDYAB_API_URL)
  --raw=URL             آدرس فایل نرخ فعلی (پیش‌فرض: data/rates.json در مخزن)
  --log=path            مسیر JSONL (پیش‌فرض: docs/phase-03-comparison-log.jsonl)
  --no-save             فقط گزارش چاپ شود و در JSONL ذخیره نشود
  --tolerance-abs=N     تلورانس مطلق تومان (پیش‌فرض 0.5)
  --tolerance-pct=P     تلورانس درصدی (پیش‌فرض 0)
  --max-time-diff-ms=N  اختلاف مجاز زمان منبع (پیش‌فرض 60000)
  --min-days=N          حداقل روزهای پیوسته سالم برای summary (پیش‌فرض 14)`);
  process.exit(0);
}

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
    return await res.json();
  } finally { clearTimeout(timer); }
}

async function readLog(path) {
  try {
    const text = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
    const records = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try { records.push(JSON.parse(line)); } catch { /* خطوط خراب نادیده گرفته می‌شوند */ }
    }
    return records;
  } catch (e) {
    if (e && e.code === 'ENOENT') return [];
    throw e;
  }
}

if (hasFlag('summary')) {
  const records = await readLog(logPath);
  const summary = summarizeLog(records, { minDays });
  console.log(JSON.stringify(summary, null, 2));
  process.exit(summary.ready ? 0 : 1);
}

const apiUrl = arg('api', process.env.GOLDYAB_API_URL);
if (!apiUrl) {
  console.error('API URL لازم است: --api=https://.../v1/rates.php یا GOLDYAB_API_URL');
  process.exit(2);
}
const rawUrl = arg('raw', DEFAULT_RAW);
const [rawRates, apiResponse] = await Promise.all([fetchJson(rawUrl), fetchJson(apiUrl)]);
const report = compareSnapshots(rawRates, apiResponse, {
  toleranceAbs: numberArg('tolerance-abs', 0.5),
  tolerancePct: numberArg('tolerance-pct', 0),
  maxTimeDiffMs: numberArg('max-time-diff-ms', 60000),
});
console.log(JSON.stringify(report, null, 2));
if (!hasFlag('no-save')) {
  const target = resolve(process.cwd(), logPath);
  await mkdir(dirname(target), { recursive: true });
  await appendFile(target, JSON.stringify(report) + '\n', 'utf8');
  console.error('logged to', target);
}
process.exit(report.ok ? 0 : 1);
