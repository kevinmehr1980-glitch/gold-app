/* نسخه آزمایشی ۳ روزه: قبل از بارگذاری اپ بررسی می‌شود و بعد از پایان مهلت هیچ بخشی اجرا نمی‌شود. */
import {
  TRIAL_KEY, TRIAL_COOKIE, parseRecord, serializeRecord, evaluateTrial, mergeRecords,
  formatRemaining, formatExpiryDate,
} from './trial-core.js';
import { isAndroidApp, androidAppUrl } from './native.js';

const DB_NAME = 'goldyab-trial';
const STORE = 'state';
const IDB_KEY = 'trial';
const SERVER = 'https://amin.ovh/goldyab/trial.php';
const DID_KEY = 'goldyab.trial.did';
let record = null;
let expiresAt = 0;
let watchdog = 0;
let locking = false;

function readLocal() {
  try { return parseRecord(localStorage.getItem(TRIAL_KEY)); } catch (e) { return null; }
}

function writeLocal(rec) {
  try { localStorage.setItem(TRIAL_KEY, serializeRecord(rec)); } catch (e) { /* حافظه در دسترس نیست */ }
}

function readCookie() {
  try {
    const name = TRIAL_COOKIE + '=';
    for (const part of document.cookie.split(';')) {
      const item = part.trim();
      if (item.startsWith(name)) return parseRecord(item.slice(name.length));
    }
  } catch (e) { /* کوکی در دسترس نیست */ }
  return null;
}

function writeCookie(rec) {
  try {
    const base = location.pathname.replace(/[^/]*$/, '') || '/';
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    const maxAge = 10 * 365 * 24 * 60 * 60;
    document.cookie = `${TRIAL_COOKIE}=${encodeURIComponent(serializeRecord(rec))}; Max-Age=${maxAge}; Path=${base}; SameSite=Lax${secure}`;
  } catch (e) { /* کوکی در دسترس نیست */ }
}

function openDb() {
  return new Promise((resolve, reject) => {
    try {
      if (!('indexedDB' in window)) return reject(new Error('no idb'));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    } catch (e) { reject(e); }
  });
}

async function readIdb() {
  try {
    const db = await openDb();
    return await new Promise(resolve => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(parseRecord(req.result));
      req.onerror = () => resolve(null);
      setTimeout(() => resolve(null), 700);
    }).finally(() => { try { db.close(); } catch (e) { /* بسته شد */ } });
  } catch (e) { return null; }
}

async function writeIdb(rec) {
  try {
    const db = await openDb();
    await new Promise(resolve => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(serializeRecord(rec), IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
      setTimeout(resolve, 700);
    });
    db.close();
  } catch (e) { /* ذخیره پشتیبان در دسترس نیست */ }
}

async function persist(rec) {
  writeLocal(rec);
  writeCookie(rec);
  writeIdb(rec);
}

// شناسه دستگاه را پوسته اندروید در # نشانی می‌گذارد و با حذف و نصب عوض نمی‌شود
function deviceId() {
  const m = /[#&]did=([0-9a-f]{8,64})/.exec(location.hash);
  try {
    if (m) localStorage.setItem(DID_KEY, m[1]);
    return m ? m[1] : localStorage.getItem(DID_KEY);
  } catch (e) { return m ? m[1] : null; }
}

async function serverRecord(id, local) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const age = local ? Math.max(0, Date.now() - local.start) : 0;
    const res = await fetch(SERVER, { method: 'POST', body: new URLSearchParams({ id, age }), signal: ctrl.signal });
    if (!res.ok) return null;
    const data = await res.json();
    const elapsed = data.now - data.start;
    if (!Number.isFinite(elapsed) || elapsed < 0) return null;
    const now = Date.now();
    return { v: 1, start: now - elapsed, last: now };
  } catch (e) { return null; }
  finally { clearTimeout(timer); }
}

function offlineScreen() {
  const text = document.createElement('p');
  text.textContent = 'برای فعال‌سازی نسخه آزمایشی، اینترنت را وصل کنید.';
  const retry = document.createElement('button');
  retry.className = 'btn';
  retry.textContent = 'تلاش دوباره';
  retry.onclick = () => location.reload();
  const card = document.createElement('div');
  card.className = 'trial-lock-card';
  card.append(text, retry);
  const lock = document.createElement('div');
  lock.className = 'trial-lock';
  lock.append(card);
  document.body.className = 'trial-locked';
  document.body.replaceChildren(lock);
}

async function loadRecord() {
  const fromLs = readLocal();
  const fromCookie = readCookie();
  const fromIdb = await readIdb();
  const local = mergeRecords([fromLs, fromCookie, fromIdb]);
  const id = deviceId();
  const remote = id ? await serverRecord(id, local) : null;
  if (id && !remote && !local) return null;
  const merged = mergeRecords([local, remote]);
  if (merged) return merged;
  const now = Date.now();
  return { v: 1, start: now, last: now };
}

function syncNative(exp) {
  try {
    if (!isAndroidApp() || !(exp > 0)) return;
    const key = 'goldyab.trial.native.sync';
    if (sessionStorage.getItem(key) === String(exp)) return;
    sessionStorage.setItem(key, String(exp));
    location.href = androidAppUrl('trial', 'expires', String(exp), location.href);
  } catch (e) { /* مرورگر معمولی */ }
}

function armNativeSync(exp) {
  try {
    if (!isAndroidApp() || !(exp > 0)) return;
    const once = () => setTimeout(() => syncNative(exp), 30);
    window.addEventListener('click', once, { once: true, capture: true });
    window.addEventListener('keydown', once, { once: true, capture: true });
  } catch (e) { /* مرورگر معمولی */ }
}

function lockScreen(ev) {
  if (locking) return;
  locking = true;
  const lock = document.createElement('div');
  lock.className = 'trial-lock';
  lock.setAttribute('role', 'alert');
  lock.innerHTML =
    '<div class="trial-lock-card">' +
      '<div class="trial-lock-mark" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20"/></svg>' +
      '</div>' +
      '<div class="trial-lock-brand">طلا<span>یاب</span></div>' +
      '<h1 class="trial-lock-title">مهلت ۳ روزه تمام شد</h1>' +
      '<p class="trial-lock-text">این نسخه آزمایشی ۳ روز اعتبار داشت و حالا مهلتش تموم شده. برای ادامه، نسخه کامل رو از فروشنده بگیر.</p>' +
      '<p class="trial-lock-date">پایان اعتبار: ' + formatExpiryDate(ev.expiresAt) + '</p>' +
    '</div>';
  document.body.className = 'trial-locked';
  document.body.replaceChildren(lock);
  document.title = 'طلایاب — پایان مهلت آزمایشی';
  if (watchdog) { clearInterval(watchdog); watchdog = 0; }
  armNativeSync(ev.expiresAt);
}

function updateTrialInfo() {
  const el = document.getElementById('trial-left');
  if (el) el.textContent = formatRemaining(expiresAt - Date.now());
}

function addTrialInfo() {
  const versionEl = document.getElementById('app-version');
  if (!versionEl) return;
  const versionRow = versionEl.closest('.rate-row');
  const row = document.createElement('div');
  row.className = 'rate-row';
  const label = document.createElement('span');
  label.className = 'lbl';
  label.textContent = 'اعتبار نسخه آزمایشی';
  const value = document.createElement('span');
  value.className = 'val';
  value.id = 'trial-left';
  row.append(label, value);
  if (versionRow && versionRow.parentNode) {
    versionRow.parentNode.insertBefore(row, versionRow.nextSibling);
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.id = 'trial-hint';
    hint.textContent = 'این نسخه آزمایشی است؛ ۳ روز بعد از اولین اجرا غیرفعال می‌شود.';
    row.parentNode.insertBefore(hint, row.nextSibling);
  }
  updateTrialInfo();
}

function startWatchdog() {
  const tick = () => {
    const now = Date.now();
    const result = evaluateTrial(record, now);
    if (result.locked) {
      persist(result.record);
      lockScreen(result);
      setTimeout(() => { try { location.reload(); } catch (e) { /* صفحه قفل ماند */ } }, 60);
      return;
    }
    if (result.record.last !== record.last) {
      record = result.record;
      persist(record);
    }
    updateTrialInfo();
  };
  watchdog = setInterval(tick, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  window.addEventListener('focus', tick);
  window.addEventListener('pageshow', tick);
}

async function boot() {
  record = await loadRecord();
  if (!record) {
    offlineScreen();
    return;
  }
  const result = evaluateTrial(record, Date.now());
  if (result.locked) {
    lockScreen(result);
    return;
  }
  record = result.record;
  expiresAt = result.expiresAt;
  persist(record);
  document.body.classList.remove('trial-checking');
  await import('./app.js?v=32');
  addTrialInfo();
  armNativeSync(expiresAt);
  startWatchdog();
}

boot();
