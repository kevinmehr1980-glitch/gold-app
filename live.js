/* چرخه‌ی دریافت نرخ زنده و تتر */
import { state, LS_LIVE, LS_PREV, LIVE_ERROR_NETWORK, LIVE_ERROR_STORAGE, LIVE_ERROR_INVALID, LIVE_ERROR_OLDER, LIVE_EVERY_MS, USDT_EVERY_MS } from './config.js';
import { shouldReplaceLive } from './freshness-core.js';
import { $ } from './util.js';
import { unfa } from './format.js';
import { setInput } from './input.js';
import { storageSet, normalizeLive } from './storage.js';
import { defaultCoinPrice } from './rates.js';
import { fetchLive, usdtRate } from './net.js';
import { renderAll, renderFx, renderStatus } from './render.js';
import { checkAlerts } from './alerts.js';
import { refreshHistory } from './chart.js';

// اگر مقدار پیش‌فرض سکه در فیلد مانده، با تغییر نرخ هم به‌روز شود (ورودی کاربر دست نمی‌خورد)
export function withCoinDefault(change) {
  const before = defaultCoinPrice(state.coinKey);
  change();
  if (Number(unfa($('c-price').value)) === before) setInput('c-price', defaultCoinPrice(state.coinKey));
}

export async function refreshLive() {
  if (!state.S.auto) { document.body.classList.remove('loading'); renderAll(); return; }
  if (state.liveBusy) return;
  state.liveBusy = true;
  state.lastLiveAttempt = Date.now();
  renderStatus('در حال دریافت…');
  try {
    const d = await fetchLive();
    const fresh = normalizeLive(d);
    if (!fresh) throw new Error('invalid-live-data');
    if (!shouldReplaceLive(state.LIVE, fresh)) throw new Error('older-live-data');
    // تا تأیید کامل نرخ تازه، هیچ تغییری در LIVE فعلی ایجاد نمی‌شود.
    const prevG18 = state.LIVE ? state.LIVE.geram18 : null; // نرخ دریافت قبلی؛ حتی اگر تغییری نکرده باشد
    withCoinDefault(() => { state.LIVE = fresh; });
    if (prevG18 != null) storageSet(LS_PREV, JSON.stringify({ geram18: prevG18 }));
    const saved = storageSet(LS_LIVE, JSON.stringify(state.LIVE));
    state.liveError = saved ? '' : LIVE_ERROR_STORAGE;
    checkAlerts();
  } catch (e) {
    state.liveError = e && e.message === 'invalid-live-data' ? LIVE_ERROR_INVALID
      : e && e.message === 'older-live-data' ? LIVE_ERROR_OLDER : LIVE_ERROR_NETWORK;
  } finally { state.liveBusy = false; document.body.classList.remove('loading'); }
  renderAll();
  refreshHistory();
}

// تتر هر دقیقه؛ بدون درخواست همزمان تکراری
export async function refreshUsdt() {
  const { S, LIVE } = state;
  if (!S.auto || state.liveBusy || state.usdtBusy || !LIVE || !LIVE.fx) return;
  state.usdtBusy = true;
  try {
    const u = await usdtRate();
    if (!u || !state.LIVE || !state.LIVE.fx) return;
    state.LIVE.fx.usdt = u.value;
    state.LIVE.fxMeta.usdt = { src: u.src, at: u.at };
    const saved = storageSet(LS_LIVE, JSON.stringify(state.LIVE));
    if (saved && state.liveError === LIVE_ERROR_STORAGE) state.liveError = '';
    renderFx(); renderStatus();
  } finally { state.usdtBusy = false; }
}

export function startLive() {
  refreshLive();
  setInterval(refreshLive, LIVE_EVERY_MS);
  setInterval(refreshUsdt, USDT_EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (Date.now() - state.lastLiveAttempt >= LIVE_EVERY_MS) refreshLive();
      refreshUsdt();
    }
  });
  // بازگشت اتصال: دریافت زودهنگام نرخ تازه و بررسی دوباره هشدارها؛ قطع اتصال برنامه را متوقف نمی‌کند.
  window.addEventListener('online', () => {
    if (state.S.auto) refreshLive();
    else { renderStatus(); checkAlerts(); }
  });
  window.addEventListener('offline', () => {
    state.liveError = LIVE_ERROR_NETWORK;
    renderStatus();
  });
}
