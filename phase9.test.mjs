/* تست فاز ۹: هشدار قیمت/درصد/حباب/سود، ساعات سکوت، سابقه، ضدتکرار/کهنگی، پل وب و بخش بومی/ویجت */
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const E = require('./engine.js');
const ROOT = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(resolve(ROOT, p), 'utf8').replace(/^\uFEFF/, '');
const coreCode = read('alerts-core.js');
const A = await import('data:text/javascript;base64,' + Buffer.from(coreCode).toString('base64'));

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}
function close(got, want, eps = 1e-9) {
  return Number.isFinite(got) && Math.abs(got - want) <= Math.max(eps, Math.abs(want) * 1e-12);
}
const T0 = Date.UTC(2026, 5, 1, 10, 0, 0); // 13:30 تهران
const HOUR = 3600 * 1000;
const MIN = 60 * 1000;

// ---------- ساختار، نرمال‌سازی و مهاجرت ----------
const empty = A.emptyAlerts();
check('empty alerts v2 has all new rule groups', empty.v === 2 && empty.gold.hi === null && empty.coin.lo === null &&
  empty.pct.up === null && empty.pct.down === null && empty.bubble.hi === null && empty.profit.target === null);
check('empty alerts quiet defaults and history/lastFired empty', empty.quiet.enabled === false && empty.quiet.start === '23:00' &&
  empty.quiet.end === '07:00' && Array.isArray(empty.history) && empty.history.length === 0 &&
  typeof empty.fired === 'object' && typeof empty.lastFired === 'object');
check('normalize null returns empty v2', JSON.stringify(A.normalizeAlertsData(null)) === JSON.stringify(empty));

const legacy = A.normalizeAlertsData({
  gold: { hi: 26000000, lo: 20000000 }, coin: { hi: null, lo: 100000000 },
  fired: { 'gold-hi': true, 'coin-lo': true },
});
check('legacy price thresholds and fired migrate to v2', legacy.v === 2 && legacy.gold.hi === 26000000 &&
  legacy.gold.lo === 20000000 && legacy.coin.hi === null && legacy.coin.lo === 100000000 &&
  legacy.fired['gold-hi'] === true && legacy.fired['coin-lo'] === true);
check('legacy migration fills silent new fields', legacy.pct.up === null && legacy.bubble.hi === null &&
  legacy.profit.target === null && legacy.quiet.enabled === false && legacy.history.length === 0);

const bad = A.normalizeAlertsData({
  gold: { hi: -1, lo: 'x' }, coin: null,
  pct: { up: 0, down: 150 }, bubble: { hi: 0 }, profit: { target: -5 },
  quiet: { enabled: 'yes', start: '25:00', end: 'bad' },
  fired: { 'gold-hi': true, 'gold-lo': false, bad: true, 'gold-pct-up': 'x', 'bubble-hi': true },
  lastFired: { 'gold-hi': 123, bad: 5, 'coin-hi': -1, 'profit-target': 'x' },
  history: 'not-array',
});
check('invalid thresholds sanitized to null', bad.gold.hi === null && bad.gold.lo === null && bad.coin.hi === null &&
  bad.pct.up === null && bad.pct.down === null && bad.bubble.hi === null && bad.profit.target === null);
check('invalid quiet sanitized safely', bad.quiet.enabled === false && bad.quiet.start === '23:00' && bad.quiet.end === '07:00');
check('fired kept only known boolean true', bad.fired['gold-hi'] === true && bad.fired['gold-lo'] === undefined &&
  bad.fired.bad === undefined && bad.fired['gold-pct-up'] === undefined && bad.fired['bubble-hi'] === true);
check('lastFired kept only known positive numbers', bad.lastFired['gold-hi'] === 123 &&
  bad.lastFired.bad === undefined && bad.lastFired['coin-hi'] === undefined && bad.lastFired['profit-target'] === undefined);
check('non-array history becomes empty', Array.isArray(bad.history) && bad.history.length === 0);

const q = A.normalizeQuiet({ enabled: true, start: '22:30', end: '06:15' });
check('normalizeQuiet keeps valid enabled window', q.enabled === true && q.start === '22:30' && q.end === '06:15');
const qBad = A.normalizeQuiet({ enabled: true, start: '9:00', end: '24:00' });
check('normalizeQuiet resets invalid times individually', qBad.start === '23:00' && qBad.end === '07:00');
check('normalizeQuiet null returns defaults', JSON.stringify(A.normalizeQuiet(null)) === JSON.stringify(A.QUIET_DEFAULT));

const hEntries = [];
for (let i = 0; i < 60; i++) {
  hEntries.push({ id: 'gold-hi', kind: 'price', title: 't', body: 'b' + i, at: T0 - i * MIN, price: 1e6 + i, limit: 1e6 });
}
hEntries.push({ id: 'bad', kind: 'price', title: 't', body: 'bad', at: T0 });
hEntries.push({ id: 'bubble-hi', kind: 'bubble', title: 't', body: '', at: T0 + MIN });
hEntries.push({ id: 'profit-target', kind: 'profit', title: 't', body: 'ok', at: 'bad' });
const hNorm = A.normalizeAlertsData({ history: hEntries });
check('history sorted newest-first and capped at 50', hNorm.history.length === 50 && hNorm.history[0].body === 'b0' &&
  hNorm.history[49].body === 'b49' && hNorm.history.every(e => e.id === 'gold-hi'));
check('history drops unknown id, empty body and bad timestamp', !hNorm.history.some(e => e.body === 'bad' || e.body === 'ok'));
const hLong = A.normalizeAlertsData({ history: [
  { id: 'gold-hi', kind: 'price', title: 'x'.repeat(200), body: 'y'.repeat(500), at: T0, price: 'no', limit: 5 },
] });
check('history entry text bounded and nonfinite price cleared', hLong.history[0].title.length === 120 &&
  hLong.history[0].body.length === 320 && hLong.history[0].price === null && hLong.history[0].limit === 5);

// ---------- ساعات سکوت (وقت تهران +03:30) ----------
const quietOvernight = { enabled: true, start: '23:00', end: '07:00' };
check('quiet overnight 23:30 Tehran is quiet', A.isQuietTime(quietOvernight, Date.UTC(2026, 0, 1, 20, 0)) === true);
check('quiet overnight 06:59 Tehran is quiet', A.isQuietTime(quietOvernight, Date.UTC(2026, 0, 1, 3, 29)) === true);
check('quiet overnight 07:00 Tehran is not quiet (end exclusive)', A.isQuietTime(quietOvernight, Date.UTC(2026, 0, 1, 3, 30)) === false);
check('quiet overnight 15:30 Tehran is not quiet', A.isQuietTime(quietOvernight, Date.UTC(2026, 0, 1, 12, 0)) === false);
check('quiet overnight 23:00 Tehran is quiet (start inclusive)', A.isQuietTime(quietOvernight, Date.UTC(2026, 0, 1, 19, 30)) === true);
const quietDay = { enabled: true, start: '13:00', end: '15:00' };
check('quiet same-day 13:00 start is quiet', A.isQuietTime(quietDay, Date.UTC(2026, 0, 1, 9, 30)) === true);
check('quiet same-day 14:00 is quiet', A.isQuietTime(quietDay, Date.UTC(2026, 0, 1, 10, 30)) === true);
check('quiet same-day 12:59 is not quiet', A.isQuietTime(quietDay, Date.UTC(2026, 0, 1, 9, 29)) === false);
check('quiet same-day 15:00 is not quiet', A.isQuietTime(quietDay, Date.UTC(2026, 0, 1, 11, 30)) === false);
check('quiet disabled always false', A.isQuietTime({ ...quietDay, enabled: false }, Date.UTC(2026, 0, 1, 10, 30)) === false);
check('quiet equal start/end treated as disabled', A.isQuietTime({ enabled: true, start: '10:00', end: '10:00' }, T0) === false);
check('quiet invalid time treated as disabled', A.isQuietTime({ enabled: true, start: 'bad', end: '07:00' }, T0) === false);

const baseQuiet = { ...A.emptyAlerts(), gold: { hi: 100, lo: null }, quiet: quietDay };
const quietRes = A.evaluateAlerts(baseQuiet, { now: Date.UTC(2026, 0, 1, 10, 30), gold: 200, goldFresh: true });
check('quiet time suppresses evaluation and events', quietRes.quietActive === true && quietRes.events.length === 0 &&
  quietRes.changed === false && quietRes.data.fired['gold-hi'] === undefined && quietRes.data.history.length === 0);
const quietBefore = { ...baseQuiet, fired: { 'gold-hi': true } };
const quietPreserve = A.evaluateAlerts(quietBefore, { now: Date.UTC(2026, 0, 1, 10, 30), gold: 50, goldFresh: true });
check('quiet time preserves previous fired state', quietPreserve.data.fired['gold-hi'] === true && quietPreserve.events.length === 0);

// ---------- هشدار قیمت: عبور، ضدتکرار، کهنگی و کول‌داون ----------
const priceData = { ...A.emptyAlerts(), gold: { hi: 100, lo: 80 }, coin: { hi: 500, lo: 400 } };
const r1 = A.evaluateAlerts(priceData, { now: T0, gold: 110, goldFresh: true, coin: 450, coinFresh: true });
check('gold hi crossing fires one price event', r1.events.length === 1 && r1.events[0].id === 'gold-hi' &&
  r1.events[0].kind === 'price' && r1.events[0].limit === 100 && r1.events[0].price === 110);
check('price event body is Persian and includes current/limit', r1.events[0].title.includes('هشدار قیمت') &&
  r1.events[0].body.includes('گرم ۱۸ عیار') && r1.events[0].body.includes('تومان'));
check('first crossing records fired, lastFired and history', r1.changed === true && r1.data.fired['gold-hi'] === true &&
  r1.data.lastFired['gold-hi'] === T0 && r1.data.history.length === 1 && r1.data.history[0].id === 'gold-hi');
const r2 = A.evaluateAlerts(r1.data, { now: T0 + MIN, gold: 120, goldFresh: true, coin: 450, coinFresh: true });
check('repeated hit while fired gives no duplicate event or history', r2.events.length === 0 && r2.changed === false &&
  r2.data.fired['gold-hi'] === true && r2.data.history.length === 1);
const rReset = A.evaluateAlerts(r2.data, { now: T0 + 2 * MIN, gold: 90, goldFresh: true, coin: 450, coinFresh: true });
check('falling back below threshold clears fired', rReset.changed === true && rReset.data.fired['gold-hi'] === undefined);
const rCool = A.evaluateAlerts(rReset.data, { now: T0 + 5 * MIN, gold: 130, goldFresh: true, coin: 450, coinFresh: true });
check('re-cross inside cooldown suppresses duplicate event but arms fired', rCool.events.length === 0 &&
  rCool.data.fired['gold-hi'] === true && rCool.data.lastFired['gold-hi'] === T0 && rCool.data.history.length === 1);
const rCoolReset = A.evaluateAlerts(rCool.data, { now: T0 + 6 * MIN, gold: 90, goldFresh: true, coin: 450, coinFresh: true });
const rAfterCool = A.evaluateAlerts(rCoolReset.data, { now: T0 + A.ALERT_COOLDOWN_MS + 1, gold: 140, goldFresh: true, coin: 450, coinFresh: true });
check('re-cross after cooldown fires a fresh event', rAfterCool.events.length === 1 && rAfterCool.events[0].id === 'gold-hi' &&
  rAfterCool.data.lastFired['gold-hi'] === T0 + A.ALERT_COOLDOWN_MS + 1 && rAfterCool.data.history.length === 2);

const rLo = A.evaluateAlerts(A.emptyAlerts(), { now: T0, gold: 80, goldFresh: true });
check('no lo threshold set yields no event', rLo.events.length === 0 && rLo.changed === false);
const loData = { ...A.emptyAlerts(), gold: { hi: null, lo: 80 } };
const rLoHit = A.evaluateAlerts(loData, { now: T0, gold: 80, goldFresh: true });
check('gold lo hit at exact boundary fires', rLoHit.events.length === 1 && rLoHit.events[0].id === 'gold-lo' &&
  rLoHit.events[0].body.includes('پایین‌تر از'));
const coinHiData = { ...A.emptyAlerts(), coin: { hi: 500, lo: 400 } };
const rCoin = A.evaluateAlerts(coinHiData, { now: T0, gold: 100, goldFresh: false, coin: 510, coinFresh: true });
check('coin hi fires independently when gold is stale', rCoin.events.length === 1 && rCoin.events[0].id === 'coin-hi' &&
  rCoin.events[0].kind === 'price' && rCoin.events[0].body.includes('سکه امامی'));
const rCoinLo = A.evaluateAlerts(coinHiData, { now: T0, coin: 390, coinFresh: true });
check('coin lo crossing fires below threshold', rCoinLo.events.length === 1 && rCoinLo.events[0].id === 'coin-lo');

const staleData = { ...A.emptyAlerts(), gold: { hi: 100, lo: null }, coin: { hi: 500, lo: null } };
const rStale = A.evaluateAlerts(staleData, { now: T0, gold: 200, goldFresh: false, coin: 600, coinFresh: false });
check('stale gold/coin prices never create alerts or fired', rStale.events.length === 0 && rStale.changed === false &&
  rStale.data.fired['gold-hi'] === undefined && rStale.data.fired['coin-hi'] === undefined);
const staleKeep = { ...staleData, fired: { 'gold-hi': true } };
const rStaleKeep = A.evaluateAlerts(staleKeep, { now: T0, gold: 50, goldFresh: false });
check('stale price does not clear previous fired state', rStaleKeep.data.fired['gold-hi'] === true && rStaleKeep.changed === false);
const rClearedLimit = A.evaluateAlerts(r1.data, { now: T0 + MIN, gold: 110, goldFresh: true });
const clearedData = { ...r1.data, gold: { hi: null, lo: null } };
const rLimitCleared = A.evaluateAlerts(clearedData, { now: T0 + MIN, gold: 110, goldFresh: true });
check('removing threshold clears its fired state', rLimitCleared.data.fired['gold-hi'] === undefined && rLimitCleared.changed === true);
const badPrice = A.evaluateAlerts(staleData, { now: T0, gold: -5, goldFresh: true, coin: NaN, coinFresh: true });
check('invalid numeric prices are treated as unavailable', badPrice.events.length === 0 && badPrice.changed === false);

// ---------- هشدار درصد ۲۴ ساعته ----------
const pctData = { ...A.emptyAlerts(), pct: { up: 2, down: 3 } };
const rPctUp = A.evaluateAlerts(pctData, { now: T0, gold: 103, goldFresh: true, prevGold: 100 });
check('pct up fires when 24h change exceeds threshold', rPctUp.events.length === 1 && rPctUp.events[0].id === 'gold-pct-up' &&
  rPctUp.events[0].kind === 'percent' && rPctUp.events[0].limit === 2 && rPctUp.events[0].price === 103);
check('pct body shows percent and current price', rPctUp.events[0].body.includes('افزایش ۲۴ ساعته') &&
  rPctUp.events[0].body.includes('٪') && rPctUp.events[0].body.includes('تومان'));
const rPctExact = A.evaluateAlerts(pctData, { now: T0, gold: 102, goldFresh: true, prevGold: 100 });
check('pct up exact threshold fires (inclusive)', rPctExact.events.length === 1 && rPctExact.events[0].id === 'gold-pct-up');
const rPctNo = A.evaluateAlerts(pctData, { now: T0, gold: 101.9, goldFresh: true, prevGold: 100 });
check('pct below threshold does not fire', rPctNo.events.length === 0 && rPctNo.data.fired['gold-pct-up'] === undefined);
const rPctDown = A.evaluateAlerts(pctData, { now: T0, gold: 97, goldFresh: true, prevGold: 100 });
check('pct down fires when drop exceeds threshold', rPctDown.events.length === 1 && rPctDown.events[0].id === 'gold-pct-down' &&
  rPctDown.events[0].body.includes('کاهش ۲۴ ساعته') && rPctDown.events[0].body.includes('۳٪'));
const rPctDownNo = A.evaluateAlerts(pctData, { now: T0, gold: 97, goldFresh: true, prevGold: 100 });
check('pct up and down are independent rules', rPctDown.events[0].id === 'gold-pct-down' && rPctDown.data.fired['gold-pct-up'] === undefined);
const rPctMissingRef = A.evaluateAlerts({ ...pctData, fired: { 'gold-pct-up': true } }, { now: T0, gold: 120, goldFresh: true, prevGold: null });
check('missing 24h reference skips pct and preserves fired', rPctMissingRef.events.length === 0 &&
  rPctMissingRef.data.fired['gold-pct-up'] === true && rPctMissingRef.changed === false);
const rPctZeroRef = A.evaluateAlerts(pctData, { now: T0, gold: 120, goldFresh: true, prevGold: 0 });
check('zero 24h reference skipped safely', rPctZeroRef.events.length === 0 && rPctZeroRef.changed === false);
const rPctStale = A.evaluateAlerts(pctData, { now: T0, gold: 120, goldFresh: false, prevGold: 100 });
check('stale gold skips pct alert', rPctStale.events.length === 0 && rPctStale.changed === false);
const rPctReset = A.evaluateAlerts(rPctUp.data, { now: T0 + MIN, gold: 101, goldFresh: true, prevGold: 100 });
check('pct back under threshold clears fired', rPctReset.data.fired['gold-pct-up'] === undefined && rPctReset.changed === true);
const rPctClear = A.evaluateAlerts({ ...rPctUp.data, pct: { up: null, down: null } }, { now: T0 + MIN, gold: 110, goldFresh: true, prevGold: 100 });
check('removing pct threshold clears its fired', rPctClear.data.fired['gold-pct-up'] === undefined);

// ---------- هشدار حباب ----------
const goldPx = 25000000, coinPx = 300000000;
const intrinsicRef = 8.133 * (0.9 / 0.75) * goldPx;
const bubbleRef = (coinPx - intrinsicRef) / intrinsicRef * 100;
const engineBubble = E.coinBubble({ price: coinPx, coinKey: 'emami', geram18: goldPx, count: 1 });
check('independent bubble reference matches engine', engineBubble.valid && close(engineBubble.bubblePct, bubbleRef, 1e-6));
const bubbleData = { ...A.emptyAlerts(), bubble: { hi: 10 } };
const rBubble = A.evaluateAlerts(bubbleData, { now: T0, gold: goldPx, goldFresh: true, coin: coinPx, coinFresh: true, bubblePct: bubbleRef, bubbleFresh: true });
check('bubble crossing fires bubble event', rBubble.events.length === 1 && rBubble.events[0].id === 'bubble-hi' &&
  rBubble.events[0].kind === 'bubble' && rBubble.events[0].limit === 10 && rBubble.events[0].price === coinPx);
check('bubble body includes threshold and coin price', rBubble.events[0].title.includes('حباب') &&
  rBubble.events[0].body.includes('حباب سکه امامی') && rBubble.events[0].body.includes('سکه') && rBubble.events[0].body.includes('تومان'));
const rBubbleNo = A.evaluateAlerts(bubbleData, { now: T0, gold: goldPx, goldFresh: true, coin: coinPx, coinFresh: true, bubblePct: 9.9, bubbleFresh: true });
check('bubble below threshold does not fire', rBubbleNo.events.length === 0 && rBubbleNo.data.fired['bubble-hi'] === undefined);
const rBubbleExact = A.evaluateAlerts(bubbleData, { now: T0, gold: goldPx, goldFresh: true, coin: coinPx, coinFresh: true, bubblePct: 10, bubbleFresh: true });
check('bubble exact threshold fires', rBubbleExact.events.length === 1);
const rBubbleStale = A.evaluateAlerts({ ...bubbleData, fired: { 'bubble-hi': true } }, { now: T0, bubblePct: 50, bubbleFresh: false });
check('stale bubble context skips alert and preserves fired', rBubbleStale.events.length === 0 && rBubbleStale.data.fired['bubble-hi'] === true);
const rBubbleNoCoin = A.evaluateAlerts(bubbleData, { now: T0, bubblePct: 25, bubbleFresh: true });
check('bubble event works without coin price and stores null price', rBubbleNoCoin.events.length === 1 &&
  rBubbleNoCoin.events[0].price === null && !rBubbleNoCoin.events[0].body.includes('قیمت سکه'));
const rBubbleNegative = A.evaluateAlerts(bubbleData, { now: T0, bubblePct: -5, bubbleFresh: true });
check('negative bubble does not hit positive threshold', rBubbleNegative.events.length === 0);
const rBubbleClear = A.evaluateAlerts({ ...rBubble.data, bubble: { hi: null } }, { now: T0 + MIN, bubblePct: 20, bubbleFresh: true });
check('removing bubble threshold clears fired', rBubbleClear.data.fired['bubble-hi'] === undefined);

// ---------- هشدار سود ----------
const profitData = { ...A.emptyAlerts(), profit: { target: 10000000 } };
const rProfit = A.evaluateAlerts(profitData, { now: T0, gold: 25000000, goldFresh: true, profit: 12500000, profitFresh: true });
check('profit crossing fires profit event', rProfit.events.length === 1 && rProfit.events[0].id === 'profit-target' &&
  rProfit.events[0].kind === 'profit' && rProfit.events[0].limit === 10000000 && rProfit.events[0].price === 12500000);
check('profit body includes Persian profit and target', rProfit.events[0].title.includes('سود') &&
  rProfit.events[0].body.includes('سود سبد فعال') && rProfit.events[0].body.includes('۱۲٬۵۰۰٬۰۰۰') &&
  rProfit.events[0].body.includes('۱۰٬۰۰۰٬۰۰۰'));
const rProfitExact = A.evaluateAlerts(profitData, { now: T0, gold: 25000000, goldFresh: true, profit: 10000000, profitFresh: true });
check('profit exact target fires', rProfitExact.events.length === 1);
const rProfitNo = A.evaluateAlerts(profitData, { now: T0, gold: 25000000, goldFresh: true, profit: 9999999, profitFresh: true });
check('profit below target does not fire', rProfitNo.events.length === 0 && rProfitNo.data.fired['profit-target'] === undefined);
const rProfitStale = A.evaluateAlerts({ ...profitData, fired: { 'profit-target': true } }, { now: T0, profit: 50000000, profitFresh: false });
check('stale profit context skips alert and preserves fired', rProfitStale.events.length === 0 &&
  rProfitStale.data.fired['profit-target'] === true);
const rProfitNegative = A.evaluateAlerts(profitData, { now: T0, profit: -5000000, profitFresh: true });
check('negative profit does not hit positive target', rProfitNegative.events.length === 0);
const rProfitReset = A.evaluateAlerts(rProfit.data, { now: T0 + MIN, profit: 5000000, profitFresh: true });
check('profit below target after firing clears fired', rProfitReset.data.fired['profit-target'] === undefined &&
  rProfitReset.changed === true);
const rProfitClear = A.evaluateAlerts({ ...rProfit.data, profit: { target: null } }, { now: T0 + MIN, profit: 20000000, profitFresh: true });
check('removing profit target clears fired', rProfitClear.data.fired['profit-target'] === undefined);

// ---------- چند قاعده همزمان و سقف سابقه ----------
const multiData = {
  ...A.emptyAlerts(), gold: { hi: 100, lo: null }, pct: { up: 1, down: null },
  bubble: { hi: 10 }, profit: { target: 1000 },
};
const rMulti = A.evaluateAlerts(multiData, {
  now: T0, gold: 105, goldFresh: true, prevGold: 100, coin: 300, coinFresh: true,
  bubblePct: 20, bubbleFresh: true, profit: 5000, profitFresh: true,
});
check('multiple simultaneous rules produce independent events', rMulti.events.length === 4 &&
  ['gold-hi', 'gold-pct-up', 'bubble-hi', 'profit-target'].every(id => rMulti.events.some(e => e.id === id)));
check('all simultaneous events recorded in history', rMulti.data.history.length === 4 &&
  new Set(rMulti.data.history.map(e => e.id)).size === 4);
const seed = [];
for (let i = 0; i < 49; i++) seed.push({ id: 'gold-lo', kind: 'price', title: 't', body: 'h' + i, at: T0 - (i + 1) * MIN, price: 1, limit: 1 });
const capData = { ...A.emptyAlerts(), gold: { hi: 100, lo: null }, pct: { up: 1, down: null }, history: seed };
const rCap = A.evaluateAlerts(capData, { now: T0, gold: 105, goldFresh: true, prevGold: 100 });
check('history cap keeps newest 50 after firing', rCap.data.history.length === 50 && rCap.data.history[0].id === 'gold-pct-up' &&
  rCap.data.history.some(e => e.id === 'gold-hi') && !rCap.data.history.some(e => e.body === 'h48'));

// ---------- قرارداد وب و نسخه‌ها ----------
const index = read('index.html');
const trialHtml = read('trial.html');
const alertsJs = read('alerts.js');
const alertsCore = read('alerts-core.js');
const liveJs = read('live.js');
const styles = read('styles.css');
const sw = read('sw.js');
for (const id of ['al-pct-up', 'al-pct-down', 'al-bubble-hi', 'al-profit-target', 'al-quiet-enabled', 'al-quiet-start', 'al-quiet-end', 'alert-history', 'alert-clear-history']) {
  check('index has alert field/history element ' + id, index.includes('id="' + id + '"') && trialHtml.includes('id="' + id + '"'));
}
for (const label of ['ساعات سکوت', 'سابقه هشدارها', 'حباب سکه امامی بیش از', 'سود سبد فعال بیش از', 'افزایش ۲۴ ساعته', 'کاهش ۲۴ ساعته']) {
  check('UI includes Persian label ' + label, index.includes(label));
}
check('alerts.js uses pure core evaluation and freshness', alertsJs.includes('evaluateAlerts(state.alerts') &&
  alertsJs.includes('isAlertPriceFresh(state.LIVE') && alertsJs.includes('isQuietTime(next.quiet') &&
  alertsJs.includes("from './alerts-core.js'"));
check('alerts.js computes percent reference from history', alertsJs.includes('getHistoryPoints') &&
  alertsJs.includes('referenceGold24h') && alertsJs.includes('24 * 3600 * 1000') && alertsJs.includes('6 * 3600 * 1000'));
check('alerts.js computes bubble via engine and profit via portfolio core', alertsJs.includes("coinKey: 'emami'") &&
  alertsJs.includes('coinBubble') && alertsJs.includes('computePortfolio(state.portfolio') && alertsJs.includes('totalProfit'));
check('alerts.js syncs v2 payload with new fields and portfolio summary', alertsJs.includes('version: 2') &&
  alertsJs.includes('pct: a.pct') && alertsJs.includes('bubble: a.bubble') && alertsJs.includes('profit: a.profit') &&
  alertsJs.includes('quiet: a.quiet') && alertsJs.includes('portfolio: portfolioSummary()') &&
  alertsJs.includes("androidAppUrl('alerts', 'data'"));
check('alerts.js skips browser notification inside Android app', alertsJs.includes('if (ANDROID_APP') &&
  alertsJs.includes('Notification.permission'));
check('alerts.js preserves fired/history for unchanged thresholds', alertsJs.includes('prevLimit === newLimit') &&
  alertsJs.includes('next.history = Array.isArray(old.history)'));
check('alerts.js validates new inputs with bounds', alertsJs.includes("'al-pct-up', 0.01, 100") &&
  alertsJs.includes("'al-bubble-hi', 0.1, 1000") && alertsJs.includes("'al-profit-target', 1, 1e15"));
check('alerts.js renders history list and clears it', alertsJs.includes('renderAlertHistory') &&
  alertsJs.includes('alert-history-row') && alertsJs.includes("clearBtn.addEventListener('click'"));
check('alerts.js keeps storage key from config', alertsJs.includes('LS_ALERTS') && read('config.js').includes("LS_ALERTS = 'goldyab.alerts.v1'"));
check('alerts-core has no DOM or network access', !/document\.|window\.|fetch\(|localStorage/.test(alertsCore));
check('live.js handles online reconnect and offline status', liveJs.includes("addEventListener('online'") &&
  liveJs.includes("addEventListener('offline'") && liveJs.includes('refreshLive()') && liveJs.includes('LIVE_ERROR_NETWORK'));
check('styles include quiet checkbox and history rows', styles.includes('.check-row') && styles.includes('.alert-history-row') &&
  styles.includes('.alert-kind') && styles.includes('.alert-history-head'));
for (const [name, text, token] of [
  ['index styles v30', index, 'styles.css?v=30'], ['trial styles v30', trialHtml, 'styles.css?v=30'],
  ['index app v40', index, 'app.js?v=40'], ['trial script v18', trialHtml, 'trial.js?v=18'],
  ['trial.js imports app v40', read('trial.js'), "import('./app.js?v=40')"],
  ['sw cache v67', sw, "const CACHE = 'goldyab-v67'"], ['sw app v40', sw, './app.js?v=40'],
  ['sw styles v30', sw, './styles.css?v=30'], ['sw trial v18', sw, './trial.js?v=18'],
]) check('version pointer ' + name, text.includes(token));
check('sw includes alerts modules', sw.includes('./alerts-core.js') && sw.includes('./alerts.js'));
check('mk-trial version matches trial script', read('scripts/mk-trial.mjs').includes("TRIAL_JS_VERSION = '18'"));
check('CI runs phase9 and repo test lists it', read('.github/workflows/test.yml').includes('phase9.test.mjs') &&
  read('repo.test.mjs').includes('phase9.test.mjs'));

// ---------- قرارداد بومی اندروید: AlertSyncActivity ----------
const syncJava = read('twa/native/AlertSyncActivity.java');
const jobJava = read('twa/native/PriceAlertJobService.java');
const widgetJava = read('twa/native/GoldWidgetProvider.java');
const installer = read('twa/install_native_updater.py');
check('sync activity keeps input size bound and accepts legacy/v2', syncJava.includes('encoded.length() > 4096') &&
  syncJava.includes('version != 1 && version != 2') && syncJava.includes('Base64.decode') &&
  syncJava.includes('trim().startsWith("{")'));
check('sync activity normalizes all four alert groups', syncJava.includes('normalizeLimitObject(input, "pct"') &&
  syncJava.includes('normalizeLimitObject(input, "bubble"') && syncJava.includes('normalizeLimitObject(input, "profit"') &&
  syncJava.includes('"gold-pct-up"') && syncJava.includes('"profit-target"'));
check('sync activity validates threshold ranges', syncJava.includes('0.01, 100') &&
  syncJava.includes('0.1, 1000') && syncJava.includes('1, 1e15'));
check('sync activity validates quiet times and computes Tehran quiet', syncJava.includes('TIME_PATTERN') &&
  syncJava.includes('"23:00"') && syncJava.includes('"07:00"') && syncJava.includes('isQuietNow') &&
  syncJava.includes('GMT+03:30') && syncJava.includes('Calendar.HOUR_OF_DAY'));
check('sync activity validates portfolio summary', syncJava.includes('validateOptionalNumber(portfolio, "weight"') &&
  syncJava.includes('validateOptionalNumber(portfolio, "cost"') && syncJava.includes('validateOptionalNumber(portfolio, "realizedProfit"'));
check('sync activity merges fired state and stores FIRED pref', syncJava.includes('mergeFiredState(next)') &&
  syncJava.includes('.putString(FIRED, storedFired.toString())') && syncJava.includes('if (!finite(after) || !finite(before) || before != after)'));
check('sync activity clears all limits when disabled', syncJava.includes('input.optInt("enabled", 1) != 1') &&
  syncJava.includes('input.getJSONObject("pct")') && syncJava.includes('input.getJSONObject("bubble")') &&
  syncJava.includes('input.getJSONObject("profit")'));
check('sync activity schedules persisted network job and updates widget', syncJava.includes('JobInfo.NETWORK_TYPE_ANY') &&
  syncJava.includes('setPeriodic(PERIOD_MS)') && syncJava.includes('setPersisted(true)') &&
  syncJava.includes('setBackoffCriteria') && syncJava.includes('GoldWidgetProvider.updateWidget(this)'));
check('hasLimits covers all new rules via RULE_IDS', syncJava.includes('for (String id : RULE_IDS)') &&
  syncJava.includes('limitOf(config, id)') && syncJava.includes('input.remove("lastFired")'));

// ---------- قرارداد بومی اندروید: PriceAlertJobService ----------
check('job service keeps primary rates URL and history URL', jobJava.includes('main/data/rates.json') &&
  jobJava.includes('main/data/history.json') && jobJava.includes('HISTORY_URL'));
check('job service keeps freshness ordering required by phase 3', jobJava.includes('!Freshness.isAlertFresh(at, now)') &&
  jobJava.indexOf('!Freshness.isAlertFresh') < jobJava.indexOf('boolean hit =') &&
  jobJava.includes('Freshness.isAcceptableTime') && jobJava.includes('Freshness.validNumber') &&
  !jobJava.includes('YEARS_2020'));
check('job service handles quiet hours before evaluation', jobJava.includes('AlertSyncActivity.isQuietNow(config, now)') &&
  jobJava.indexOf('isQuietNow') < jobJava.indexOf('boolean hit ='));
check('job service fetches 24h reference from history.json', jobJava.includes('fetchHistoryGold24h(now)') &&
  jobJava.includes('24L * 3600 * 1000') && jobJava.includes('6L * 3600 * 1000') && jobJava.includes('"points"'));
check('job service implements percent, bubble and profit rules', jobJava.includes('"gold-pct-up"') &&
  jobJava.includes('"gold-pct-down"') && jobJava.includes('"bubble-hi"') && jobJava.includes('"profit-target"') &&
  jobJava.includes('changePct >=') && jobJava.includes('bubblePct >=') && jobJava.includes('profit >= limit'));
check('job service uses emami weight/purity constants for bubble', jobJava.includes('EMAMI_WEIGHT = 8.133') &&
  jobJava.includes('EMAMI_PURITY = 0.9') && jobJava.includes('GOLD_PURITY = 0.75'));
check('job service computes portfolio total profit', jobJava.includes('weight * prices.gold - cost') &&
  jobJava.includes('realizedProfit') && jobJava.includes('portfolio != null && goldFresh'));
check('job service uses distinct notification ids for all rule types', jobJava.includes('4000 +') &&
  jobJava.includes('4100') && jobJava.includes('4110') && jobJava.includes('4200') && jobJava.includes('4300'));
check('job service appends history and updates widget data', jobJava.includes('appendHistory(') &&
  jobJava.includes('AlertSyncActivity.HISTORY') && jobJava.includes('storeWidgetPrices(prices)') &&
  jobJava.includes('GoldWidgetProvider.updateWidget(this)') && jobJava.includes('KEY_LAST_ALERT'));
check('job service supports retry/stop and trial/notification gates', jobJava.includes('return true;') &&
  jobJava.includes('onStopJob') && jobJava.includes('TrialSyncActivity.isExpired(this)') &&
  jobJava.includes('POST_NOTIFICATIONS') && jobJava.includes('areNotificationsEnabled()'));
check('job service formats Persian digits with valid Java string literals', jobJava.includes('"۰۱۲۳۴۵۶۷۸۹".charAt') &&
  !/'[۰-۹]{2,}'/.test(jobJava));
check('job service updates widget before quiet/permission early exits', jobJava.indexOf('storeWidgetPrices(prices)') <
  jobJava.indexOf('isQuietNow(config, now)') && jobJava.indexOf('storeWidgetPrices(prices)') <
  jobJava.indexOf('areNotificationsEnabled()'));

// ---------- ویجت و نصب‌کننده ----------
check('widget provider and resources exist', existsSync(resolve(ROOT, 'twa/native/GoldWidgetProvider.java')) &&
  existsSync(resolve(ROOT, 'twa/native/goldyab_widget.xml')) && existsSync(resolve(ROOT, 'twa/native/gold_widget_info.xml')));
check('widget provider extends AppWidgetProvider and updates all instances', widgetJava.includes('extends AppWidgetProvider') &&
  widgetJava.includes('onUpdate(') && widgetJava.includes('getAppWidgetIds') && widgetJava.includes('updateAppWidget') &&
  widgetJava.includes('R.layout.goldyab_widget'));
check('widget provider shows gold, coin, updated and last alert', widgetJava.includes('R.id.widget_gold') &&
  widgetJava.includes('R.id.widget_coin') && widgetJava.includes('R.id.widget_meta') &&
  widgetJava.includes('KEY_LAST_ALERT') && widgetJava.includes('TrialSyncActivity.expiresAt'));
check('widget provider opens LauncherActivity via PendingIntent', widgetJava.includes('PendingIntent.getActivity') &&
  widgetJava.includes('LauncherActivity') && widgetJava.includes('setOnClickPendingIntent(R.id.widget_root'));
const widgetLayout = read('twa/native/goldyab_widget.xml');
const widgetInfo = read('twa/native/gold_widget_info.xml');
for (const id of ['widget_root', 'widget_title', 'widget_gold', 'widget_coin', 'widget_meta']) {
  check('widget layout has id ' + id, widgetLayout.includes('@+id/' + id));
}
check('widget provider info sets size/update/initial layout/category', widgetInfo.includes('appwidget-provider') &&
  widgetInfo.includes('minWidth=') && widgetInfo.includes('updatePeriodMillis=') &&
  widgetInfo.includes('@layout/goldyab_widget') && widgetInfo.includes('home_screen'));
check('installer copies widget resources and registers receiver', installer.includes('gold_widget_info.xml') &&
  installer.includes('goldyab_widget.xml') && installer.includes('LAYOUT_DIR') &&
  installer.includes('GoldWidgetProvider') && installer.includes('android.appwidget.action.APPWIDGET_UPDATE') &&
  installer.includes('@xml/gold_widget_info') && installer.includes('glob("*.java")'));
check('installer handles pre-existing manifest receiver injection', installer.includes('elif ".GoldWidgetProvider" not in text') ||
  installer.includes('GoldWidgetProvider') && installer.includes('APPWIDGET_UPDATE'));
const buildApk = read('.github/workflows/build-apk.yml');
check('APK workflows still run native installer', buildApk.includes('install_native_updater.py'));
check('test workflow does not require Android SDK for phase9', read('.github/workflows/test.yml').includes('node phase9.test.mjs'));

// ---------- مستندات ----------
const spec = read('docs/specs/phase-09.md');
check('phase 9 spec covers all required areas', ['هشدار قیمت', 'درصد', 'حباب', 'سود', 'ساعات سکوت', 'سابقه', 'ویجت',
  'اجرای پس‌زمینه', 'نرخ کهنه', 'تکراری', 'دستگاه واقعی'].every(w => spec.includes(w)));
const docsToCheck = ['docs/formulas.md', 'docs/architecture.md', 'docs/progress.md', 'docs/testing-baseline.md', 'README.md', 'AGENTS.md'];
for (const doc of docsToCheck) {
  const text = read(doc);
  check(doc + ' documents phase 9', text.includes('فاز ۹') || text.includes('phase 9') || text.includes('Phase 9') || text.includes('phase-09') || text.includes('phase9'));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
