/* ذخیره‌سازی تنظیمات و نرخ زنده در localStorage؛ منطق خالص در storage-core.js است */
import { state, LS_KEY, LS_LIVE, DEFAULTS } from './config.js';
import { normalizeSettings, normalizeLive } from './storage-core.js';

export { normalizeLive } from './storage-core.js';

export function storageGet(key) {
  try { return localStorage.getItem(key); } catch (e) { state.storageWarning = true; return null; }
}
export function storageSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch (e) { state.storageWarning = true; return false; }
}
export function storageRemove(key) {
  try { localStorage.removeItem(key); } catch (e) { state.storageWarning = true; }
}

export function loadSettings() {
  try {
    const raw = JSON.parse(storageGet(LS_KEY) || 'null');
    return normalizeSettings(raw, DEFAULTS);
  } catch (e) {
    /* JSON خراب یا حافظه در دسترس نیست → مقادیر امن پیش‌فرض */
    return normalizeSettings(null, DEFAULTS);
  }
}
export function saveSettings(s) { return storageSet(LS_KEY, JSON.stringify(s)); }

export function loadLive() {
  try { return normalizeLive(JSON.parse(storageGet(LS_LIVE) || 'null')); } catch (e) { return null; }
}
