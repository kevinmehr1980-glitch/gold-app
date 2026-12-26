/* نقطه ورود اپ: اتصال ماژول‌ها و شروع */
import { state } from './config.js';
import { $ } from './util.js';
import { loadSettings, loadLive } from './storage.js';
import { groupNumericInput } from './input.js';
import { renderBuy, renderSell, renderUsed, renderExchange, renderMelted, renderAll } from './render.js';
import { renderChartFromCache, refreshHistory, initChartRangeEvents } from './chart.js';
import { initCoinType, initCoinEvents } from './coin.js';
import { initPortfolio } from './portfolio.js';
import { initAnalytics, renderAnalytics } from './analytics.js';
import { startLive } from './live.js';
import { initSettings, initSettingsEvents } from './settings.js';
import { initTabs, initTheme, initIntro } from './ui.js';
import { initAlerts } from './alerts.js';
import { initShare } from './share.js';
import { initUpdate } from './update.js';

state.S = loadSettings();
state.LIVE = loadLive();

/* ---------- اتصال رویدادها ---------- */
// رویداد نمایندگی‌شده، فیلدهای دینامیک تنظیمات را هم پس از بازنشانی پوشش می‌دهد.
document.addEventListener('input', e => {
  if (e.target.matches('.app input[inputmode="decimal"]:not([type="password"]), .app input[inputmode="numeric"]:not([type="password"])')) groupNumericInput(e.target);
});
['b-weight', 'b-unit', 'b-ojrat', 'b-sood', 'b-tax', 'b-budget']
  .forEach(id => $(id).addEventListener('input', renderBuy));
['s-weight', 's-fee'].forEach(id => $(id).addEventListener('input', renderSell));
['u-weight', 'u-discount'].forEach(id => $(id).addEventListener('input', renderUsed));
['x-old-weight', 'x-new-weight', 'x-old-fee'].forEach(id => $(id).addEventListener('input', renderExchange));
['m-weight', 'm-fee'].forEach(id => $(id).addEventListener('input', renderMelted));
initCoinEvents();
initSettingsEvents();

/* ---------- شروع ---------- */
for (const id of ['c-group', 'c-type']) $(id).setAttribute('role', 'group');
$('c-group').setAttribute('aria-label', 'گروه سکه');
$('c-type').setAttribute('aria-label', 'نوع سکه');
$('set-mode').setAttribute('role', 'group');
$('set-mode').setAttribute('aria-label', 'منبع نرخ');
for (const id of ['buy-result', 'budget-result', 'sell-result', 'used-result', 'exchange-result', 'melted-result', 'coin-result', 'pf-summary', 'pf-tx-list', 'pf-invoice-view', 'badge', 'saveBtn']) {
  $(id).setAttribute('aria-live', 'polite'); $(id).setAttribute('aria-atomic', 'true');
}
initIntro();
initTabs();
initTheme();
initCoinType();
initPortfolio();
initChartRangeEvents();
initAnalytics();
initSettings();
initAlerts();
initShare();
initUpdate();
document.querySelectorAll('.app input[inputmode="decimal"]:not([type="password"]), .app input[inputmode="numeric"]:not([type="password"])').forEach(groupNumericInput);
renderAll();
renderChartFromCache();
renderAnalytics();
refreshHistory();
document.addEventListener('goldyab:range', renderAnalytics);
document.addEventListener('goldyab:history', renderAnalytics);
document.addEventListener('goldyab:portfolio', () => { renderChartFromCache(); renderAnalytics(); });
startLive();

// ثبت Service Worker برای حالت آفلاین (فقط روی http/https)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
