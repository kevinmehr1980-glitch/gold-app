/* هشدار قیمت: آستانه بالا/پایین برای گرم ۱۸ و سکه امامی؛ هر عبور فقط یک‌بار اعلان می‌دهد */
import { state, LS_ALERTS } from './config.js';
import { $, validNumber } from './util.js';
import { fa, fmt, unfa } from './format.js';
import { setInput, setFieldError } from './input.js';
import { storageGet, storageSet } from './storage.js';
import { useLive } from './rates.js';
import { ICON_OK, ICON_WARN, ICON_SAVE } from './icons.js';
import { isAndroidApp, androidAppUrl } from './native.js';

const ANDROID_APP = isAndroidApp();

const ITEMS = [
  { key: 'gold', title: 'گرم ۱۸ عیار', price: () => useLive() ? state.LIVE.geram18 : null },
  { key: 'coin', title: 'سکه امامی', price: () => useLive() ? state.LIVE.coinEmami : null },
];
const DIRS = ['hi', 'lo'];
const LIMIT_MAX = 1e12;

function emptyAlerts() {
  return { gold: { hi: null, lo: null }, coin: { hi: null, lo: null }, fired: {} };
}

function loadAlerts() {
  const base = emptyAlerts();
  try {
    const v = JSON.parse(storageGet(LS_ALERTS) || 'null');
    if (!v || typeof v !== 'object') return base;
    for (const item of ITEMS) for (const dir of DIRS) {
      base[item.key][dir] = validNumber(v[item.key] && v[item.key][dir], 1, LIMIT_MAX) ?? null;
    }
    if (v.fired && typeof v.fired === 'object') base.fired = v.fired;
  } catch (e) { /* داده خراب: هشدارهای خالی */ }
  return base;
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

// هر آستانه وقتی عبور می‌کند اعلان می‌دهد و تا برگشت قیمت از آستانه، دوباره اعلان نمی‌دهد
export function checkAlerts() {
  const a = state.alerts;
  if (!a) return;
  let changed = false;
  for (const item of ITEMS) {
    const price = item.price();
    if (!(price > 0)) continue;
    for (const dir of DIRS) {
      const limit = a[item.key][dir];
      const id = item.key + '-' + dir;
      if (limit == null) {
        if (a.fired[id]) { delete a.fired[id]; changed = true; }
        continue;
      }
      const hit = dir === 'hi' ? price >= limit : price <= limit;
      if (hit && !a.fired[id]) {
        a.fired[id] = true; changed = true;
        const word = dir === 'hi' ? 'به بالاتر از' : 'به زیر';
        notify('طلایاب: هشدار قیمت', `${item.title} ${word} ${fa(fmt(limit))} تومان رسید. قیمت فعلی: ${fa(fmt(price))} تومان`, id);
      } else if (!hit && a.fired[id]) {
        delete a.fired[id]; changed = true;
      }
    }
  }
  if (changed) saveAlerts();
}

function readLimit(el) {
  const raw = el.value.trim();
  if (!raw) { setFieldError(el, ''); return { ok: true, value: null }; }
  const n = Number(unfa(raw));
  const ok = Number.isFinite(n) && n >= 1 && n <= LIMIT_MAX;
  setFieldError(el, ok ? '' : 'یه عدد مثبت درست وارد کنید.');
  return { ok, value: ok ? n : null };
}

function setStatus(text, ok) {
  $('alert-status').textContent = text;
  $('alert-status').classList.toggle('warning', !ok);
}

// فقط از رویداد کلیک صدا زده می‌شود تا Chrome اجازه بازکردن Activity را بدهد.
export function syncBackgroundAlerts() {
  if (!ANDROID_APP || !state.alerts) return false;
  const payload = {
    version: 1,
    enabled: state.S.auto ? 1 : 0,
    gold: state.alerts.gold,
    coin: state.alerts.coin,
    fired: state.alerts.fired,
  };
  location.href = androidAppUrl('alerts', 'data', JSON.stringify(payload), location.href);
  return true;
}

export function initAlerts() {
  state.alerts = loadAlerts();
  $('alert-mode').textContent = ANDROID_APP ? 'حتی با برنامه بسته' : 'وقتی برنامه باز است';
  for (const item of ITEMS) for (const dir of DIRS) {
    setInput(`al-${item.key}-${dir}`, state.alerts[item.key][dir] ?? '');
  }
  $('alertBtn').addEventListener('click', () => {
    // در APK مجوز native درخواست می‌شود؛ در مرورگر درخواست باید مستقیم با کلیک باشد.
    if (!ANDROID_APP && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    const next = emptyAlerts();
    let valid = true;
    for (const item of ITEMS) for (const dir of DIRS) {
      const r = readLimit($(`al-${item.key}-${dir}`));
      valid = valid && r.ok;
      next[item.key][dir] = r.value;
    }
    if (!valid) {
      $('alertBtn').innerHTML = `${ICON_WARN}<span>یه سری عدد درست نیست</span>`;
      setStatus('', true);
      return;
    }
    // آستانه‌ای که بدون تغییر مانده، وضعیت عبورش حفظ می‌شود تا اعلان تکراری نیاید
    for (const item of ITEMS) for (const dir of DIRS) {
      const id = item.key + '-' + dir;
      if (state.alerts.fired[id] && state.alerts[item.key][dir] === next[item.key][dir]) next.fired[id] = true;
    }
    state.alerts = next;
    const ok = saveAlerts();
    if (!ANDROID_APP) checkAlerts();
    const hasAny = ITEMS.some(item => DIRS.some(dir => next[item.key][dir] != null));
    const background = ok && syncBackgroundAlerts();
    const denied = !ANDROID_APP && 'Notification' in window && Notification.permission === 'denied';
    $('alertBtn').innerHTML = !ok ? `${ICON_WARN}<span>ذخیره نشد</span>` : `${ICON_OK}<span>ذخیره شد</span>`;
    const message = background
      ? (hasAny ? 'هشدارها ذخیره شد. در پس‌زمینه حدوداً هر ۱۵ دقیقه یک‌بار بررسی می‌شوند؛ زمان دقیقش به باتری و گوشی بستگی دارد.' : 'همه هشدارهای پس‌زمینه خاموش شدند.')
      : denied ? 'اجازه اعلان در تنظیمات گوشی بسته است؛ هشدارها فعلاً فقط داخل خود برنامه نشان داده می‌شوند.'
      : useLive() ? 'هشدارها ذخیره شد. فقط وقتی برنامه باز است بررسی می‌شوند.' : 'فعلاً نرخ خودکار خاموش است؛ به‌محض رسیدن نرخ، هشدارها بررسی می‌شوند.';
    setStatus(message, ok && !denied);
    setTimeout(() => { $('alertBtn').innerHTML = `${ICON_SAVE}<span>ذخیره هشدارها</span>`; }, 2500);
  });
}
