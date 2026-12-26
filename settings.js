/* تب تنظیمات: خواندن، اعتبارسنجی، ذخیره و بازنشانی */
import { state, DEFAULTS, LS_LIVE } from './config.js';
import { $, cloneData, validNumber } from './util.js';
import { unfa } from './format.js';
import { setInput, setFieldError, initFieldErrors } from './input.js';
import { saveSettings, storageRemove } from './storage.js';
import { defaultCoinPrice } from './rates.js';
import { refreshLive } from './live.js';
import { renderAll } from './render.js';
import { initCoinType } from './coin.js';
import { ICON_OK, ICON_WARN, ICON_SAVE } from './icons.js';
import { syncBackgroundAlerts } from './alerts.js';

const E = window.GoldEngine;

function applyCalculationDefaults() {
  for (const [id, value] of Object.entries({ 'b-ojrat': state.S.ojrat, 'b-sood': state.S.sood, 'b-tax': state.S.tax, 's-fee': state.S.fee, 'm-fee': state.S.fee, 'u-discount': 0, 'x-old-fee': 0 })) setInput(id, value);
}
export function connectLabels() {
  document.querySelectorAll('.field label').forEach(label => {
    const input = label.parentElement.querySelector('input, select');
    if (input && input.id) label.htmlFor = input.id;
  });
}
export function initSettings() {
  const live18 = state.LIVE && validNumber(state.LIVE.geram18, 1, 1e12) != null ? state.LIVE.geram18 : null;
  const manual18 = state.S.geram18At == null && live18 != null ? Math.round(live18) : state.S.geram18;
  for (const k of ['ojrat', 'sood', 'tax', 'fee']) setInput('set-' + k, state.S[k]);
  setInput('set-geram18', manual18);
  initMode();
  $('set-coins').innerHTML = Object.keys(E.COINS).map(k => `
    <div class="field"><label for="set-coin-${k}">${E.COINS[k].title}</label>
      <input type="text" id="set-coin-${k}" inputmode="decimal"></div>`).join('');
  for (const k of Object.keys(E.COINS)) setInput('set-coin-' + k, state.S.coins[k]);
  applyCalculationDefaults();
  initFieldErrors();
  connectLabels();
}
function initMode() {
  document.querySelectorAll('#set-mode .opt').forEach(b => {
    const on = (b.dataset.v === 'auto') === state.S.auto;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  });
}
function collectSettings() {
  const next = cloneData(state.S);
  const read = (id, min, max, current) => {
    const el = $(id), raw = el.value.trim();
    if (!raw) { setFieldError(el, ''); return current; }
    const n = Number(unfa(raw));
    const valid = Number.isFinite(n) && n >= min && n <= max;
    setFieldError(el, valid ? '' : 'این عدد خیلی بزرگ یا خیلی کوچک است.');
    return valid ? n : null;
  };
  next.geram18 = read('set-geram18', 1, 1e12, state.S.geram18);
  for (const k of ['ojrat', 'sood', 'tax', 'fee']) next[k] = read('set-' + k, 0, 100, state.S[k]);
  for (const k of Object.keys(E.COINS)) next.coins[k] = read('set-coin-' + k, 1, 1e12, state.S.coins[k]);
  const values = [next.geram18, next.ojrat, next.sood, next.tax, next.fee, ...Object.values(next.coins)];
  if (values.some(v => v === null)) return false;
  next.geram18At = next.geram18 === state.S.geram18 ? state.S.geram18At : Date.now();
  state.S = next;
  return true;
}

export function initSettingsEvents() {
  $('saveBtn').addEventListener('click', () => {
    const oldCoinDefault = defaultCoinPrice(state.coinKey);
    const valid = collectSettings();
    const saved = valid && saveSettings(state.S);
    if (valid) {
      if (Number(unfa($('c-price').value)) === oldCoinDefault) setInput('c-price', defaultCoinPrice(state.coinKey));
      applyCalculationDefaults();
      initCoinType();
      renderAll();
      connectLabels();
    }
    $('saveBtn').innerHTML = !valid ? `${ICON_WARN}<span>یه سری عدد درست نیست</span>` : saved ? `${ICON_OK}<span>ذخیره شد</span>` : `${ICON_WARN}<span>ذخیره نشد</span>`;
    setTimeout(() => { $('saveBtn').innerHTML = `${ICON_SAVE}<span>ذخیره تنظیمات</span>`; }, 2500);
  });
  $('set-mode').addEventListener('click', e => {
    const b = e.target.closest('.opt'); if (!b) return;
    state.S.auto = b.dataset.v === 'auto';
    saveSettings(state.S);
    initMode();
    syncBackgroundAlerts();
    refreshLive();
  });
  $('set-geram18').addEventListener('input', renderAll);
  $('refreshBtn').addEventListener('click', () => { state.lastLiveAttempt = 0; refreshLive(); });
  $('resetBtn').addEventListener('click', () => {
    state.S = cloneData(DEFAULTS);
    state.LIVE = null; state.liveError = '';
    storageRemove(LS_LIVE);
    saveSettings(state.S);
    state.coinGroup = 'cbi'; state.coinKey = 'emami';
    setInput('c-price', ''); setInput('c-count', 1);
    initSettings();
    initCoinType();
    renderAll();
    syncBackgroundAlerts();
    refreshLive();
  });
}
