/* هشدار قیمت، درصد، حباب و سود: ارزیابی خالص در alerts-core.js، اعلان/سابقه/ساعات سکوت و همگام‌سازی اندروید */
import { state, LS_ALERTS } from './config.js';
import { $ } from './util.js';
import { fa, fmt, unfa, stampFa } from './format.js';
import { setInput, setFieldError } from './input.js';
import { storageGet, storageSet } from './storage.js';
import { emptyAlerts, normalizeAlertsData, evaluateAlerts, isQuietTime } from './alerts-core.js';
import { isAlertPriceFresh } from './freshness-core.js';
import { useLive } from './rates.js';
import { getHistoryPoints } from './chart.js';
import { computePortfolio } from './portfolio-core.js';
import { ICON_OK, ICON_WARN, ICON_SAVE } from './icons.js';
import { isAndroidApp, androidAppUrl } from './native.js';

const ANDROID_APP = isAndroidApp();
const LIMIT_MAX = 1e12;
const ITEMS = [
  { key: 'gold', title: 'گرم ۱۸ عیار', price: () => useLive() ? state.LIVE.geram18 : null },
  { key: 'coin', title: 'سکه امامی', price: () => useLive() ? state.LIVE.coinEmami : null },
];
const DIRS = ['hi', 'lo'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function loadAlerts() {
  try {
    return normalizeAlertsData(JSON.parse(storageGet(LS_ALERTS) || 'null'));
  } catch (e) {
    /* داده خراب: هشدارهای خالی */
    return normalizeAlertsData(null);
  }
}

function saveAlerts() {
  return storageSet(LS_ALERTS, JSON.stringify(state.alerts));
}

// در APK اعلان native جداگانه ساخته می‌شود؛ اعلان Chrome/TWA مسیر پشت‌سر هم آن را تکرار نکند.
async function notify(title, body, tag) {
  if (ANDROID_APP || !('Notification' in window) || Notification.permission !== 'granted') return;
  const icon = new URL('icons/icon-192.png', location.href).href;
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg) await reg.showNotification(title, { body, tag, icon });
    else new Notification(title, { body, tag, icon });
  } catch (e) { /* اعلان ناموفق، برنامه را متوقف نمی‌کند */ }
}

// نرخ مرجع ۲۴ ساعت قبل گرم ۱۸ از تاریخچه محلی؛ نزدیک‌ترین نقطه در فاصله حداکثر ۶ ساعت
function referenceGold24h(now) {
  const points = getHistoryPoints();
  if (!Array.isArray(points) || !points.length) return null;
  const target = now - 24 * 3600 * 1000;
  let best = null, bestDist = Infinity;
  for (const p of points) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const dist = Math.abs(p[0] - target);
    if (dist < bestDist) { bestDist = dist; best = p; }
  }
  return best && bestDist <= 6 * 3600 * 1000 ? best[1] : null;
}

function computeBubblePct(gold, coin) {
  try {
    const b = window.GoldEngine.coinBubble({ price: coin, coinKey: 'emami', geram18: gold, count: 1 });
    return b && b.valid && typeof b.bubblePct === 'number' && Number.isFinite(b.bubblePct) ? b.bubblePct : null;
  } catch (e) { return null; }
}

function computeProfit(gold) {
  if (!state.portfolio) return null;
  try {
    const p = computePortfolio(state.portfolio, state.portfolio.activeId, gold);
    return p && p.ok && typeof p.totalProfit === 'number' && Number.isFinite(p.totalProfit) ? p.totalProfit : null;
  } catch (e) { return null; }
}

function renderAlertHistory() {
  const box = $('alert-history');
  if (!box) return;
  const list = state.alerts && Array.isArray(state.alerts.history) ? state.alerts.history : [];
  if (!list.length) {
    box.innerHTML = '<div class="hint">هنوز هشداری ثبت نشده است.</div>';
    return;
  }
  const kindLabels = { price: 'قیمت', percent: 'درصد', bubble: 'حباب', profit: 'سود' };
  box.innerHTML = list.slice(0, 10).map(ev =>
    `<div class="alert-history-row"><div class="alert-history-head"><span class="alert-kind">${esc(kindLabels[ev.kind] || ev.kind)}</span><span class="dim">${esc(stampFa(ev.at))}</span></div><div>${esc(ev.body)}</div></div>`
  ).join('');
}

// هر عبور فقط یک‌بار اعلان/ثبت می‌شود؛ نرخ کهنه/نامعتبر و ساعات سکوت در alerts-core.js اعمال می‌شوند
export function checkAlerts() {
  if (!state.alerts) return null;
  const now = Date.now();
  const goldFresh = isAlertPriceFresh(state.LIVE, 'gold', now);
  const coinFresh = isAlertPriceFresh(state.LIVE, 'coin', now);
  const live = state.LIVE;
  const gold = goldFresh && live ? live.geram18 : null;
  const coin = coinFresh && live ? live.coinEmami : null;
  const prevGold = goldFresh ? referenceGold24h(now) : null;
  let bubblePct = null, bubbleFresh = false;
  if (goldFresh && coinFresh && gold > 0 && coin > 0) {
    bubblePct = computeBubblePct(gold, coin);
    bubbleFresh = bubblePct != null;
  }
  let profit = null, profitFresh = false;
  if (goldFresh && gold > 0) {
    profit = computeProfit(gold);
    profitFresh = profit != null;
  }
  const res = evaluateAlerts(state.alerts, {
    now, gold, goldFresh, coin, coinFresh, prevGold, bubblePct, bubbleFresh, profit, profitFresh,
  });
  state.alerts = res.data;
  if (res.changed) saveAlerts();
  for (const ev of res.events) notify(ev.title, ev.body, ev.id);
  renderAlertHistory();
  return res;
}

function readPrice(id, min, max, message) {
  const el = $(id);
  const raw = el.value.trim();
  if (!raw) { setFieldError(el, ''); return { ok: true, value: null }; }
  const n = Number(unfa(raw));
  const ok = Number.isFinite(n) && n >= min && n <= max;
  setFieldError(el, ok ? '' : message);
  return { ok, value: ok ? n : null };
}

function setStatus(text, ok) {
  const el = $('alert-status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('warning', !ok);
}

function portfolioSummary() {
  if (!state.portfolio) return null;
  try {
    const p = computePortfolio(state.portfolio, state.portfolio.activeId, 0);
    if (!p || !p.ok) return null;
    return {
      weight: Number.isFinite(p.weight) ? p.weight : 0,
      cost: Number.isFinite(p.cost) ? p.cost : 0,
      realizedProfit: Number.isFinite(p.realizedProfit) ? p.realizedProfit : 0,
    };
  } catch (e) { return null; }
}

// فقط از رویداد کلیک صدا زده می‌شود تا Chrome اجازه بازکردن Activity را بدهد.
export function syncBackgroundAlerts() {
  if (!ANDROID_APP || !state.alerts) return false;
  const a = normalizeAlertsData(state.alerts);
  const payload = {
    version: 2,
    enabled: state.S.auto ? 1 : 0,
    gold: a.gold,
    coin: a.coin,
    pct: a.pct,
    bubble: a.bubble,
    profit: a.profit,
    quiet: a.quiet,
    fired: a.fired,
    lastFired: a.lastFired,
    portfolio: portfolioSummary(),
  };
  location.href = androidAppUrl('alerts', 'data', JSON.stringify(payload), location.href);
  return true;
}

export function initAlerts() {
  state.alerts = loadAlerts();
  const a = state.alerts;
  $('alert-mode').textContent = ANDROID_APP ? 'حتی با برنامه بسته' : 'وقتی برنامه باز است';
  for (const item of ITEMS) for (const dir of DIRS) {
    setInput(`al-${item.key}-${dir}`, a[item.key][dir] ?? '');
  }
  setInput('al-pct-up', a.pct.up ?? '');
  setInput('al-pct-down', a.pct.down ?? '');
  setInput('al-bubble-hi', a.bubble.hi ?? '');
  setInput('al-profit-target', a.profit.target ?? '');
  const quietEnabled = $('al-quiet-enabled');
  if (quietEnabled) quietEnabled.checked = a.quiet.enabled === true;
  setInput('al-quiet-start', a.quiet.start);
  setInput('al-quiet-end', a.quiet.end);
  renderAlertHistory();

  const clearBtn = $('alert-clear-history');
  if (clearBtn) clearBtn.addEventListener('click', () => {
    if (!state.alerts) return;
    state.alerts.history = [];
    saveAlerts();
    renderAlertHistory();
  });

  $('alertBtn').addEventListener('click', () => {
    // در APK مجوز native درخواست می‌شود؛ در مرورگر درخواست باید مستقیم با کلیک باشد.
    if (!ANDROID_APP && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    const old = state.alerts;
    const next = emptyAlerts();
    let valid = true;
    for (const item of ITEMS) for (const dir of DIRS) {
      const r = readPrice(`al-${item.key}-${dir}`, 1, LIMIT_MAX, 'یک عدد مثبت وارد کنید.');
      valid = valid && r.ok;
      next[item.key][dir] = r.value;
    }
    const pctUp = readPrice('al-pct-up', 0.01, 100, 'عدد بین ۰٫۰۱ تا ۱۰۰ وارد کنید.');
    const pctDown = readPrice('al-pct-down', 0.01, 100, 'عدد بین ۰٫۰۱ تا ۱۰۰ وارد کنید.');
    const bubbleHi = readPrice('al-bubble-hi', 0.1, 1000, 'عدد بین ۰٫۱ تا ۱۰۰۰ وارد کنید.');
    const profitTarget = readPrice('al-profit-target', 1, 1e15, 'یک عدد مثبت وارد کنید.');
    valid = valid && pctUp.ok && pctDown.ok && bubbleHi.ok && profitTarget.ok;
    next.pct.up = pctUp.value; next.pct.down = pctDown.value;
    next.bubble.hi = bubbleHi.value;
    next.profit.target = profitTarget.value;

    const quietOn = $('al-quiet-enabled') ? $('al-quiet-enabled').checked : false;
    const startEl = $('al-quiet-start'), endEl = $('al-quiet-end');
    const startOk = TIME_RE.test(startEl.value), endOk = TIME_RE.test(endEl.value);
    if (quietOn && !startOk) setFieldError(startEl, 'ساعت شروع را درست وارد کنید.');
    if (quietOn && !endOk) setFieldError(endEl, 'ساعت پایان را درست وارد کنید.');
    if (quietOn && (!startOk || !endOk)) valid = false;
    else if (quietOn) { setFieldError(startEl, ''); setFieldError(endEl, ''); }
    next.quiet = {
      enabled: quietOn,
      start: startOk ? startEl.value : old.quiet.start,
      end: endOk ? endEl.value : old.quiet.end,
    };
    if (!valid) {
      $('alertBtn').innerHTML = `${ICON_WARN}<span>چند عدد درست نیست</span>`;
      setStatus('', true);
      return;
    }
    // آستانه‌ای که بدون تغییر مانده، وضعیت عبورش حفظ می‌شود تا اعلان تکراری نیاید
    next.history = Array.isArray(old.history) ? old.history.slice() : [];
    next.lastFired = old.lastFired ? { ...old.lastFired } : {};
    const pairs = [
      ['gold-hi', old.gold.hi, next.gold.hi], ['gold-lo', old.gold.lo, next.gold.lo],
      ['coin-hi', old.coin.hi, next.coin.hi], ['coin-lo', old.coin.lo, next.coin.lo],
      ['gold-pct-up', old.pct.up, next.pct.up], ['gold-pct-down', old.pct.down, next.pct.down],
      ['bubble-hi', old.bubble.hi, next.bubble.hi], ['profit-target', old.profit.target, next.profit.target],
    ];
    for (const [id, prevLimit, newLimit] of pairs) {
      if (old.fired[id] && prevLimit === newLimit) next.fired[id] = true;
    }
    state.alerts = next;
    const ok = saveAlerts();
    if (!ANDROID_APP) checkAlerts();
    const hasAny = pairs.some(([, , newLimit]) => newLimit != null);
    const background = ok && syncBackgroundAlerts();
    const denied = !ANDROID_APP && 'Notification' in window && Notification.permission === 'denied';
    $('alertBtn').innerHTML = !ok ? `${ICON_WARN}<span>ذخیره نشد</span>` : `${ICON_OK}<span>ذخیره شد</span>`;
    const quietNow = isQuietTime(next.quiet, Date.now());
    let message = background
      ? (hasAny ? 'هشدارها ذخیره شد. در پس‌زمینه حدوداً هر ۱۵ دقیقه یک‌بار بررسی می‌شوند؛ زمان دقیقش به باتری و گوشی بستگی دارد.' : 'همه هشدارهای پس‌زمینه خاموش شدند.')
      : denied ? 'اجازه اعلان در تنظیمات گوشی بسته است؛ هشدارها فعلاً فقط داخل خود برنامه نشان داده می‌شوند.'
      : useLive() ? 'هشدارها ذخیره شد. فقط وقتی برنامه باز است بررسی می‌شوند.' : 'فعلاً نرخ خودکار خاموش است؛ به‌محض رسیدن نرخ، هشدارها بررسی می‌شوند.';
    if (quietNow) message = 'ساعات سکوت فعال است؛ در این بازه هشداری ارسال نمی‌شود. ' + message;
    setStatus(message, ok && !denied);
    renderAlertHistory();
    setTimeout(() => { $('alertBtn').innerHTML = `${ICON_SAVE}<span>ذخیره هشدارها</span>`; }, 2500);
  });
}
