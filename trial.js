/* نسخه آزمایشی/اشتراکی: مجوز امضاشده با زمان سرور، مهلت آفلاین، فعال‌سازی/تمدید/انتقال دستگاه و دسترسی به داده شخصی پس از قفل */
import {
  TRIAL_KEY, TRIAL_COOKIE, parseRecord as parseLegacyRecord, serializeRecord as serializeLegacyRecord,
  evaluateTrial as evaluateLegacy, mergeRecords as mergeLegacy, formatRemaining, formatExpiryDate,
} from './trial-core.js';
import {
  LICENSE_RECORD_KEY, LICENSE_COOKIE, LICENSE_REFRESH_MS, LICENSE_SYNC_RETRY_MS,
  normalizeDeviceId, deviceKeyFromId, createLicenseClock, evaluateLicense,
  parseLicenseRecord, serializeLicenseRecord, createRevokedRecord, mergeLicenseRecords,
  verifyLicenseToken, validateLicenseClaims, buildPersonalDataExport, personalDataFilename,
} from './license-core.js';
import { LICENSE_URL, LICENSE_PUBLIC_KEY } from './config.js';
import { isAndroidApp, androidAppUrl } from './native.js';

const DB_NAME = 'goldyab-trial';
const STORE = 'state';
const DID_KEY = 'goldyab.trial.did';
const DID_COOKIE = 'goldyab_did';
const SERVER_TIMEOUT_MS = 8000;
let deviceIdValue = '';
let deviceKey = '';
let record = null; // رکورد مجوز امضاشده {token, clock} یا {revoked:true, at}
let legacyRecord = null; // رکورد تریال قدیمی برای مهاجرت/fallback
let currentClaims = null;
let currentEvaluation = null;
let legacyMode = false;
let watchdog = 0;
let locking = false;
let appLoaded = false;
let syncBusy = false;
let lastSyncAttempt = 0;
let nativeListenerArmed = false;
let lockRetryHandler = null;

/* ---------- ذخیره‌سازی سه‌گانه ---------- */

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

async function readIdbKey(key) {
  try {
    const db = await openDb();
    return await new Promise(resolve => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      setTimeout(() => resolve(null), 700);
    }).finally(() => { try { db.close(); } catch (e) { /* بسته شد */ } });
  } catch (e) { return null; }
}

async function writeIdbKey(key, value) {
  try {
    const db = await openDb();
    await new Promise(resolve => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      if (value === null || value === undefined) store.delete(key);
      else store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
      setTimeout(resolve, 700);
    });
    db.close();
  } catch (e) { /* ذخیره پشتیبان در دسترس نیست */ }
}

function cookieValue(name) {
  try {
    const prefix = name + '=';
    for (const part of document.cookie.split(';')) {
      const item = part.trim();
      if (item.startsWith(prefix)) return decodeURIComponent(item.slice(prefix.length));
    }
  } catch (e) { /* کوکی در دسترس نیست */ }
  return null;
}

function writeCookie(name, value, maxAge) {
  try {
    const base = location.pathname.replace(/[^/]*$/, '') || '/';
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=${base}; SameSite=Lax${secure}`;
  } catch (e) { /* کوکی در دسترس نیست */ }
}

/* ---------- شناسه دستگاه ---------- */

function randomDeviceId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function hashDeviceId() {
  const m = /[#&]did=([0-9a-fA-F]{8,64})/.exec(location.hash);
  return m ? normalizeDeviceId(m[1]) : null;
}

async function ensureDeviceId() {
  const fromHash = hashDeviceId();
  if (fromHash) {
    try { localStorage.setItem(DID_KEY, fromHash); } catch (e) { /* حافظه در دسترس نیست */ }
    writeCookie(DID_COOKIE, fromHash, 10 * 365 * 24 * 60 * 60);
    await writeIdbKey('did', fromHash);
    return fromHash;
  }
  let stored = null;
  try { stored = normalizeDeviceId(localStorage.getItem(DID_KEY)); } catch (e) { /* حافظه در دسترس نیست */ }
  if (!stored) stored = normalizeDeviceId(cookieValue(DID_COOKIE));
  if (!stored) stored = normalizeDeviceId(await readIdbKey('did'));
  if (!stored) {
    stored = randomDeviceId();
    await writeIdbKey('did', stored);
  }
  try { localStorage.setItem(DID_KEY, stored); } catch (e) { /* حافظه در دسترس نیست */ }
  writeCookie(DID_COOKIE, stored, 10 * 365 * 24 * 60 * 60);
  return stored;
}

/* ---------- رکورد مجوز امضاشده ---------- */

function readLicenseLocal() {
  try { return parseLicenseRecord(localStorage.getItem(LICENSE_RECORD_KEY)); } catch (e) { return null; }
}

function readLicenseCookie() {
  return parseLicenseRecord(cookieValue(LICENSE_COOKIE));
}

async function readLicenseRecords() {
  return [readLicenseLocal(), readLicenseCookie(), parseLicenseRecord(await readIdbKey('license'))];
}

async function persistLicense(next) {
  if (!next) {
    try { localStorage.removeItem(LICENSE_RECORD_KEY); } catch (e) { /* حافظه در دسترس نیست */ }
    writeCookie(LICENSE_COOKIE, '', 0);
    await writeIdbKey('license', null);
    return;
  }
  const serialized = serializeLicenseRecord(next);
  try { localStorage.setItem(LICENSE_RECORD_KEY, serialized); } catch (e) { /* حافظه در دسترس نیست */ }
  writeCookie(LICENSE_COOKIE, serialized, 10 * 365 * 24 * 60 * 60);
  await writeIdbKey('license', serialized);
}

/* ---------- رکورد تریال قدیمی (مهاجرت/fallback آفلاین) ---------- */

function readLegacyLocal() {
  try { return parseLegacyRecord(localStorage.getItem(TRIAL_KEY)); } catch (e) { return null; }
}

function readLegacyCookie() {
  return parseLegacyRecord(cookieValue(TRIAL_COOKIE));
}

async function loadLegacyRecord() {
  const fromIdb = parseLegacyRecord(await readIdbKey('trial'));
  return mergeLegacy([readLegacyLocal(), readLegacyCookie(), fromIdb]);
}

async function persistLegacyLegacy(rec) {
  const serialized = serializeLegacyRecord(rec);
  try { localStorage.setItem(TRIAL_KEY, serialized); } catch (e) { /* حافظه در دسترس نیست */ }
  writeCookie(TRIAL_COOKIE, serialized, 10 * 365 * 24 * 60 * 60);
  await writeIdbKey('trial', serialized);
}

/* ---------- سرور مجوز ---------- */

async function serverCall(action, extra = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), SERVER_TIMEOUT_MS);
  try {
    const body = new URLSearchParams({ action, id: deviceIdValue, ...extra });
    const res = await fetch(LICENSE_URL, { method: 'POST', body, signal: ctrl.signal, cache: 'no-store' });
    let data = null;
    try { data = await res.json(); } catch (e) { /* پاسخ نامعتبر */ }
    if (!res.ok) {
      return { ok: false, status: res.status, error: (data && typeof data.error === 'string') ? data.error : ('http_' + res.status) };
    }
    if (data && data.ok === true && data.state === 'revoked' && !data.license) {
      return { ok: true, state: 'revoked', serverNow: Number.isFinite(Number(data.now)) ? Number(data.now) : Date.now() };
    }
    if (!data || data.ok !== true || typeof data.license !== 'string') {
      return { ok: false, status: res.status, error: 'bad_response' };
    }
    const verified = await verifyLicenseToken(data.license, LICENSE_PUBLIC_KEY);
    if (!verified.ok) return { ok: false, status: res.status, error: 'bad_signature' };
    const claimError = validateLicenseClaims(verified.claims, deviceKey);
    if (claimError) return { ok: false, status: res.status, error: claimError };
    return {
      ok: true,
      state: typeof data.state === 'string' ? data.state : '',
      claims: verified.claims,
      token: data.license,
      serverNow: Number.isFinite(Number(data.now)) ? Number(data.now) : verified.claims.iat,
    };
  } catch (e) {
    return { ok: false, status: 0, error: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function storeServerLicense(res) {
  const nowLocal = Date.now();
  const clock = createLicenseClock(res.claims, nowLocal, record && !record.revoked ? record.clock : null);
  const nextRecord = { v: 1, token: res.token, clock };
  record = nextRecord;
  persistLicense(nextRecord);
  const evaluation = { ...evaluateLicense(res.claims, { deviceKey, clock, localNow: nowLocal }), claims: res.claims };
  currentClaims = res.claims;
  currentEvaluation = evaluation;
  legacyMode = false;
  return evaluation;
}

async function syncStatus() {
  if (syncBusy) return null;
  syncBusy = true;
  lastSyncAttempt = Date.now();
  try {
    const extra = {};
    if (legacyRecord) extra.age = String(Math.max(0, Date.now() - legacyRecord.start));
    const res = await serverCall('status', extra);
    if (!res.ok) return res;
    if (res.state === 'revoked') {
      const revoked = createRevokedRecord(Number.isFinite(res.serverNow) ? res.serverNow : Date.now());
      record = revoked;
      await persistLicense(revoked);
      currentClaims = null;
      currentEvaluation = revokedEvaluation();
      legacyMode = false;
      return { ok: true, revoked: true, evaluation: currentEvaluation };
    }
    const evaluation = storeServerLicense(res);
    return { ok: true, evaluation, claims: res.claims, token: res.token };
  } finally {
    syncBusy = false;
  }
}

/* ---------- همگام‌سازی native ---------- */

function nativeSignature(ev) {
  if (!ev) return '';
  const locked = !!ev.locked;
  const deadline = locked ? 0 : Math.min(ev.expiresAt || 0, ev.offlineUntil || 0);
  return locked ? 'locked' : String(deadline);
}

function syncNativeNow() {
  try {
    if (!isAndroidApp()) return;
    const ev = currentEvaluation;
    if (!ev) return;
    if (!ev.locked && !(ev.expiresAt > 0 && ev.offlineUntil > 0)) return;
    const sig = nativeSignature(ev);
    const key = 'goldyab.trial.native.sync';
    if (sessionStorage.getItem(key) === sig) return;
    sessionStorage.setItem(key, sig);
    const deadline = ev.locked ? 0 : Math.min(ev.expiresAt, ev.offlineUntil);
    location.href = androidAppUrl('trial', 'expires', String(deadline), location.href, { locked: ev.locked ? '1' : '0' });
  } catch (e) { /* مرورگر معمولی */ }
}

function armNativeSync() {
  if (nativeListenerArmed) return;
  nativeListenerArmed = true;
  try {
    if (!isAndroidApp()) return;
    const once = () => setTimeout(syncNativeNow, 30);
    window.addEventListener('click', once, { capture: true, passive: true });
    window.addEventListener('keydown', once, { capture: true, passive: true });
  } catch (e) { /* مرورگر معمولی */ }
}

/* ---------- وضعیت‌ها ---------- */

function revokedEvaluation() {
  return {
    locked: true, state: 'revoked', valid: false, reason: 'revoked', plan: null, lid: null,
    expiresAt: 0, offlineUntil: 0, remainingMs: 0, serverNow: 0, nextClock: null, needsOnline: false,
  };
}

function offlineRecordEvaluation() {
  return {
    locked: true, state: 'offline', valid: false, reason: 'offline', plan: null, lid: null,
    expiresAt: 0, offlineUntil: 0, remainingMs: 0, serverNow: 0, nextClock: null, needsOnline: true,
  };
}

function displayFor(ev) {
  switch (ev.reason) {
    case 'trial-expired':
      return {
        title: 'مهلت ۳ روزه تمام شد',
        text: 'این نسخه آزمایشی ۳ روز اعتبار داشت و حالا مهلتش تموم شده. برای ادامه، کد فعال‌سازی اشتراک رو وارد کن یا نسخه کامل رو از فروشنده بگیر.',
        dateLabel: 'پایان اعتبار',
        date: ev.expiresAt,
      };
    case 'expired':
      return {
        title: 'اشتراک تمام شد',
        text: 'مدت اشتراک به پایان رسیده. برای ادامه، کد فعال‌سازی یا تمدید رو وارد کن.',
        dateLabel: 'پایان اشتراک',
        date: ev.expiresAt,
      };
    case 'offline-grace':
      return {
        title: 'نیاز به بررسی اشتراک',
        text: 'مهلت آفلاین تمام شده. برای بررسی دوباره اشتراک، اینترنت رو وصل کن.',
        dateLabel: 'پایان مهلت آفلاین',
        date: ev.offlineUntil,
      };
    case 'clock':
      return {
        title: 'ساعت دستگاه تغییر کرده',
        text: 'برای بررسی دوباره اشتراک، اینترنت رو وصل کن.',
        dateLabel: '',
        date: 0,
      };
    case 'revoked':
      return {
        title: 'اشتراک لغو شده',
        text: 'این اشتراک غیرفعال شده. برای ادامه با فروشنده تماس بگیر.',
        dateLabel: '',
        date: 0,
      };
    case 'device-mismatch':
      return {
        title: 'این کد روی دستگاه دیگری فعال است',
        text: 'برای انتقال اشتراک به این دستگاه، کد انتقال رو از فروشنده بگیر و همراه کد فعال‌سازی وارد کن.',
        dateLabel: '',
        date: 0,
      };
    case 'offline':
      return {
        title: 'برای فعال‌سازی به اینترنت نیاز است',
        text: 'برای فعال‌سازی نسخه آزمایشی یا بررسی اشتراک، اینترنت را وصل کنید.',
        dateLabel: '',
        date: 0,
      };
    case 'invalid-license':
      return {
        title: 'وضعیت اشتراک نامشخص است',
        text: 'برای بررسی اشتراک، اینترنت رو وصل کن یا کد فعال‌سازی رو وارد کن.',
        dateLabel: '',
        date: 0,
      };
    default:
      return {
        title: 'نیاز به بررسی اشتراک',
        text: 'برای ادامه، وضعیت اشتراک را بررسی کن.',
        dateLabel: '',
        date: 0,
      };
  }
}

/* ---------- داده شخصی و خروجی ---------- */

function localStorageSnapshot() {
  const snapshot = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (typeof key === 'string') snapshot[key] = localStorage.getItem(key);
    }
  } catch (e) { /* حافظه در دسترس نیست */ }
  return snapshot;
}

function buildExportJson() {
  return JSON.stringify(buildPersonalDataExport(localStorageSnapshot(), Date.now()), null, 2);
}

function downloadPersonalData(statusEl) {
  try {
    const json = buildExportJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = personalDataFilename(Date.now());
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* آزاد شد */ } }, 10000);
    if (statusEl) statusEl.textContent = 'فایل داده‌های شخصی ساخته شد.';
  } catch (e) {
    if (statusEl) statusEl.textContent = 'ساخت فایل ممکن نشد؛ می‌توانی متن داده‌ها را کپی کنی.';
  }
}

async function copyPersonalData(statusEl, json) {
  try {
    await navigator.clipboard.writeText(json);
    if (statusEl) statusEl.textContent = 'داده‌های شخصی کپی شد.';
  } catch (e) {
    if (statusEl) statusEl.textContent = 'کپی خودکار ممکن نشد؛ متن را دستی انتخاب و کپی کن.';
  }
}

/* ---------- فرم فعال‌سازی ---------- */

function errorMessage(code) {
  switch (code) {
    case 'network': return 'اینترنت وصل نشد؛ دوباره تلاش کن.';
    case 'rate_limited': return 'تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کن.';
    case 'not_found': return 'کد فعال‌سازی پیدا نشد.';
    case 'bad_code': return 'کد فعال‌سازی معتبر نیست.';
    case 'device_mismatch':
    case 'device-mismatch':
      return 'این کد روی دستگاه دیگری فعال است؛ کد انتقال را وارد کن.';
    case 'invalid_transfer': return 'کد انتقال معتبر نیست یا مهلت آن تمام شده.';
    case 'revoked': return 'این اشتراک لغو شده است.';
    case 'license_unavailable': return 'سرویس اشتراک موقتاً در دسترس نیست.';
    case 'bad_signature': return 'پاسخ سرویس قابل تأیید نبود؛ دوباره تلاش کن.';
    default: return 'فعال‌سازی انجام نشد؛ دوباره تلاش کن.';
  }
}

async function submitActivation(code, transferToken) {
  const trimmedCode = String(code || '').trim();
  const trimmedTransfer = String(transferToken || '').trim();
  if (!trimmedCode) return { ok: false, error: 'bad_code' };
  const action = trimmedTransfer ? 'transfer' : 'activate';
  const extra = { code: trimmedCode };
  if (trimmedTransfer) extra.transfer_token = trimmedTransfer;
  const res = await serverCall(action, extra);
  if (!res.ok) return res;
  if (res.state === 'revoked') {
    const revoked = createRevokedRecord(Number.isFinite(res.serverNow) ? res.serverNow : Date.now());
    record = revoked;
    await persistLicense(revoked);
    currentClaims = null;
    currentEvaluation = revokedEvaluation();
    legacyMode = false;
    return { ok: true, revoked: true, evaluation: currentEvaluation };
  }
  const evaluation = storeServerLicense(res);
  return { ok: true, evaluation };
}

function buildActivationForm(container, { openTransfer = false } = {}) {
  const form = document.createElement('form');
  form.className = 'trial-activate';
  form.noValidate = true;
  const codeLabel = document.createElement('label');
  codeLabel.className = 'sr-only';
  codeLabel.textContent = 'کد فعال‌سازی اشتراک';
  codeLabel.htmlFor = 'trial-code';
  const codeInput = document.createElement('input');
  codeInput.id = 'trial-code';
  codeInput.className = 'trial-input';
  codeInput.type = 'text';
  codeInput.autocomplete = 'off';
  codeInput.spellcheck = false;
  codeInput.placeholder = 'کد فعال‌سازی اشتراک';
  codeInput.maxLength = 40;
  codeInput.dir = 'ltr';
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'btn trial-submit';
  submit.textContent = 'فعال‌سازی';
  const details = document.createElement('details');
  details.className = 'trial-transfer';
  if (openTransfer) details.open = true;
  const summary = document.createElement('summary');
  summary.textContent = 'تعویض دستگاه / کد انتقال';
  const transferLabel = document.createElement('label');
  transferLabel.className = 'sr-only';
  transferLabel.textContent = 'کد انتقال دستگاه';
  transferLabel.htmlFor = 'trial-transfer';
  const transferInput = document.createElement('input');
  transferInput.id = 'trial-transfer';
  transferInput.className = 'trial-input';
  transferInput.type = 'text';
  transferInput.autocomplete = 'off';
  transferInput.spellcheck = false;
  transferInput.placeholder = 'کد انتقال دستگاه (در صورت تعویض دستگاه)';
  transferInput.maxLength = 64;
  transferInput.dir = 'ltr';
  details.append(summary, transferLabel, transferInput);
  const status = document.createElement('div');
  status.className = 'hint trial-activate-status';
  status.setAttribute('role', 'status');
  form.append(codeLabel, codeInput, submit, details, status);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    status.textContent = 'در حال بررسی…';
    const result = await submitActivation(codeInput.value, transferInput.value);
    if (!result.ok) {
      status.textContent = errorMessage(result.error);
      if (result.error === 'device_mismatch' || result.error === 'device-mismatch') details.open = true;
      submit.disabled = false;
      return;
    }
    if (result.revoked) {
      lockScreen(result.evaluation);
      return;
    }
    if (result.evaluation.locked) {
      status.textContent = displayFor(result.evaluation).text;
      submit.disabled = false;
      return;
    }
    if (locking) location.reload();
    else {
      status.textContent = 'اشتراک فعال شد.';
      submit.disabled = false;
      codeInput.value = '';
      transferInput.value = '';
      updateLicenseInfo();
      syncNativeNow();
    }
  });
  container.append(form);
  return form;
}

function buildDataSection(container) {
  const details = document.createElement('details');
  details.className = 'trial-data';
  const summary = document.createElement('summary');
  summary.textContent = 'مشاهده و خروجی داده‌های من';
  const note = document.createElement('p');
  note.className = 'trial-data-note';
  note.textContent = 'داده‌های شخصی فقط روی همین دستگاه ذخیره شده‌اند و بدون اینترنت قابل مشاهده و دانلود هستند.';
  const pre = document.createElement('pre');
  pre.className = 'trial-data-pre';
  pre.dir = 'ltr';
  pre.hidden = true;
  const actions = document.createElement('div');
  actions.className = 'trial-data-actions';
  const showBtn = document.createElement('button');
  showBtn.type = 'button';
  showBtn.className = 'btn sec trial-data-btn';
  showBtn.textContent = 'نمایش داده‌ها';
  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.className = 'btn trial-data-btn';
  downloadBtn.textContent = 'دانلود فایل JSON';
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn sec trial-data-btn';
  copyBtn.textContent = 'کپی داده‌ها';
  const status = document.createElement('div');
  status.className = 'hint';
  status.setAttribute('role', 'status');
  const refreshPreview = () => {
    const json = buildExportJson();
    pre.textContent = json;
    return json;
  };
  showBtn.addEventListener('click', () => {
    if (pre.hidden) { refreshPreview(); pre.hidden = false; showBtn.textContent = 'بستن نمایش'; }
    else { pre.hidden = true; showBtn.textContent = 'نمایش داده‌ها'; }
  });
  downloadBtn.addEventListener('click', () => { refreshPreview(); downloadPersonalData(status); });
  copyBtn.addEventListener('click', () => { copyPersonalData(status, refreshPreview()); });
  details.addEventListener('toggle', () => {
    if (details.open) refreshPreview();
  });
  actions.append(showBtn, downloadBtn, copyBtn);
  details.append(summary, note, actions, pre, status);
  container.append(details);
  return details;
}

/* ---------- صفحه قفل ---------- */

function renderLock(ev) {
  const view = displayFor(ev);
  const lock = document.createElement('div');
  lock.className = 'trial-lock';
  lock.setAttribute('role', 'alert');
  const card = document.createElement('div');
  card.className = 'trial-lock-card';
  const mark = document.createElement('div');
  mark.className = 'trial-lock-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20"/></svg>';
  const brand = document.createElement('div');
  brand.className = 'trial-lock-brand';
  brand.append(document.createTextNode('طلا'));
  const brandSpan = document.createElement('span');
  brandSpan.textContent = 'یاب';
  brand.append(brandSpan);
  const title = document.createElement('h1');
  title.className = 'trial-lock-title';
  title.textContent = view.title;
  const text = document.createElement('p');
  text.className = 'trial-lock-text';
  text.textContent = view.text;
  card.append(mark, brand, title, text);
  if (view.date > 0) {
    const date = document.createElement('p');
    date.className = 'trial-lock-date';
    date.textContent = view.dateLabel + ': ' + formatExpiryDate(view.date);
    card.append(date);
  }
  if (ev.needsOnline || ev.reason === 'expired' || ev.reason === 'trial-expired' || ev.reason === 'invalid-license' || ev.reason === 'offline') {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn sec trial-retry';
    retry.textContent = 'بررسی دوباره اشتراک';
    const retryStatus = document.createElement('div');
    retryStatus.className = 'hint trial-activate-status';
    retryStatus.setAttribute('role', 'status');
    retry.addEventListener('click', async () => {
      if (retry.disabled) return;
      retry.disabled = true;
      retryStatus.textContent = 'در حال بررسی…';
      const res = await syncStatus();
      retry.disabled = false;
      if (!res || !res.ok) {
        retryStatus.textContent = errorMessage(res ? res.error : 'network');
        return;
      }
      if (res.revoked) { lockScreen(res.evaluation); return; }
      if (!res.evaluation.locked) {
        currentClaims = res.claims;
        currentEvaluation = res.evaluation;
        location.reload();
        return;
      }
      lockScreen(res.evaluation);
    });
    card.append(retry, retryStatus);
    lockRetryHandler = retry;
  }
  buildActivationForm(card, { openTransfer: ev.reason === 'device-mismatch' });
  buildDataSection(card);
  lock.append(card);
  return lock;
}

function lockScreen(ev) {
  const next = ev || offlineRecordEvaluation();
  currentEvaluation = next;
  locking = true;
  document.body.className = 'trial-locked';
  document.body.replaceChildren(renderLock(next));
  document.title = 'طلایاب — وضعیت اشتراک';
  if (watchdog) { clearInterval(watchdog); watchdog = 0; }
  armNativeSync();
}

function offlineScreen() {
  lockScreen(offlineRecordEvaluation());
}

/* ---------- تنظیمات نسخه ---------- */

function updateLicenseInfo() {
  const el = document.getElementById('trial-left');
  if (!el) return;
  const labelEl = document.getElementById('trial-label');
  if (legacyMode) {
    const ev = currentEvaluation;
    if (labelEl) labelEl.textContent = 'اعتبار نسخه آزمایشی';
    el.textContent = ev ? formatRemaining(ev.remaining) : formatRemaining(0);
    return;
  }
  const ev = currentEvaluation;
  if (labelEl) labelEl.textContent = currentClaims && currentClaims.plan === 'full' ? 'اشتراک' : 'اعتبار نسخه آزمایشی';
  el.textContent = ev ? formatRemaining(ev.remainingMs) : '—';
  const hint = document.getElementById('trial-hint');
  if (hint && ev && ev.claims) {
    hint.textContent = ev.claims.plan === 'trial'
      ? 'این نسخه آزمایشی است؛ ۳ روز بعد از اولین اجرا غیرفعال می‌شود.'
      : 'اشتراک تا ' + formatExpiryDate(ev.expiresAt) + ' فعال است.';
  }
}

function addTrialInfo() {
  const versionEl = document.getElementById('app-version');
  if (!versionEl) return;
  const versionRow = versionEl.closest('.rate-row');
  const row = document.createElement('div');
  row.className = 'rate-row';
  const label = document.createElement('span');
  label.className = 'lbl';
  label.id = 'trial-label';
  label.textContent = currentClaims && currentClaims.plan === 'full' ? 'اشتراک' : 'اعتبار نسخه آزمایشی';
  const value = document.createElement('span');
  value.className = 'val';
  value.id = 'trial-left';
  row.append(label, value);
  if (versionRow && versionRow.parentNode) {
    versionRow.parentNode.insertBefore(row, versionRow.nextSibling);
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.id = 'trial-hint';
    hint.textContent = '';
    row.parentNode.insertBefore(hint, row.nextSibling);
    const box = document.createElement('div');
    box.className = 'trial-settings-box';
    buildActivationForm(box, { openTransfer: false });
    row.parentNode.insertBefore(box, hint.nextSibling);
  }
  updateLicenseInfo();
}

/* ---------- بارگذاری و نگهبان ---------- */

async function unlockWithEvaluation(ev, claims, rec) {
  currentEvaluation = ev;
  currentClaims = claims || null;
  if (rec && !rec.revoked && ev.nextClock) {
    const updated = { v: 1, token: rec.token, clock: ev.nextClock };
    record = updated;
    persistLicense(updated);
  }
  document.body.classList.remove('trial-checking');
  if (!appLoaded) {
    appLoaded = true;
    await import('./app.js?v=33');
    addTrialInfo();
  }
  armNativeSync();
  startWatchdog();
  scheduleRefresh();
}

function unlockLegacy(legacyEv) {
  legacyMode = true;
  record = null;
  currentClaims = null;
  currentEvaluation = {
    locked: false, state: 'legacy', valid: true, reason: '', plan: 'trial', lid: null,
    expiresAt: legacyEv.expiresAt, offlineUntil: legacyEv.expiresAt,
    remainingMs: legacyEv.remaining, serverNow: Date.now(), nextClock: null, needsOnline: false,
    remaining: legacyEv.remaining, claims: { plan: 'trial' },
  };
  return unlockWithEvaluation(currentEvaluation, null, null).then(() => {
    persistLegacyLegacy(legacyEv.record);
    refreshIfDue(true);
  });
}

async function verifyStoredRecord(rec) {
  if (!rec || rec.revoked || !rec.token) return { ok: false, reason: 'invalid' };
  const verified = await verifyLicenseToken(rec.token, LICENSE_PUBLIC_KEY);
  if (!verified.ok) return { ok: false, reason: verified.reason };
  const claimError = validateLicenseClaims(verified.claims, deviceKey);
  if (claimError) return { ok: false, reason: claimError };
  const evaluation = evaluateLicense(verified.claims, { deviceKey, clock: rec.clock, localNow: Date.now() });
  return { ok: true, claims: verified.claims, evaluation };
}

async function tryServerBeforeLock() {
  const res = await syncStatus();
  if (!res || !res.ok) return null;
  if (res.revoked) return { evaluation: res.evaluation, revoked: true };
  return { evaluation: res.evaluation, claims: res.claims };
}

async function boot() {
  try {
    deviceIdValue = await ensureDeviceId();
    deviceKey = await deviceKeyFromId(deviceIdValue);
    if (!deviceKey) throw new Error('device_key');
  } catch (e) {
    offlineScreen();
    return;
  }
  legacyRecord = await loadLegacyRecord();
  const stored = mergeLicenseRecords(await readLicenseRecords());

  if (stored && stored.revoked) {
    record = stored;
    lockScreen(revokedEvaluation());
    return;
  }

  if (stored && stored.token) {
    record = stored;
    const verified = await verifyStoredRecord(stored);
    if (verified.ok) {
      const ev = verified.evaluation;
      currentClaims = verified.claims;
      if (!ev.locked) {
        await unlockWithEvaluation(ev, verified.claims, stored);
        refreshIfDue(true);
        return;
      }
      // قفل محلی: شاید اشتراک تمدید شده باشد؛ قبل از قفل یک بررسی آنلاین
      const server = await tryServerBeforeLock();
      if (server && server.evaluation) {
        if (server.revoked || server.evaluation.locked) { lockScreen(server.evaluation); return; }
        await unlockWithEvaluation(server.evaluation, server.claims, record);
        return;
      }
      lockScreen(ev);
      return;
    }
  }

  if (legacyRecord) {
    const legacyEv = evaluateLegacy(legacyRecord, Date.now());
    if (!legacyEv.locked) {
      await unlockLegacy(legacyEv);
      return;
    }
    const server = await tryServerBeforeLock();
    if (server && server.evaluation) {
      if (server.revoked || server.evaluation.locked) { lockScreen(server.evaluation); return; }
      await unlockWithEvaluation(server.evaluation, server.claims, record);
      return;
    }
    const mapped = {
      ...offlineRecordEvaluation(),
      reason: legacyEv.reason === 'clock' ? 'clock' : 'trial-expired',
      expiresAt: legacyEv.expiresAt, offlineUntil: legacyEv.expiresAt,
      needsOnline: legacyEv.reason === 'clock',
    };
    lockScreen(mapped);
    return;
  }

  const res = await syncStatus();
  if (res && !res.ok) {
    if (res.error === 'device_mismatch' || res.error === 'device-mismatch') {
      lockScreen({ ...offlineRecordEvaluation(), reason: 'device-mismatch', needsOnline: false });
    } else {
      lockScreen({ ...offlineRecordEvaluation(), needsOnline: true });
    }
    return;
  }
  if (res && res.revoked) { lockScreen(res.evaluation); return; }
  if (res && res.evaluation) {
    if (res.evaluation.locked) { lockScreen(res.evaluation); return; }
    await unlockWithEvaluation(res.evaluation, res.claims, record);
    return;
  }
  lockScreen(offlineRecordEvaluation());
}

async function refreshIfDue(force = false) {
  if (syncBusy) return;
  if (legacyMode && !force && Date.now() - lastSyncAttempt < LICENSE_SYNC_RETRY_MS) return;
  if (!force && Date.now() - lastSyncAttempt < LICENSE_REFRESH_MS) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const res = await syncStatus();
  if (!res || !res.ok) {
    if (res && (res.error === 'device_mismatch' || res.error === 'device-mismatch')) {
      await persistLicense(null);
      record = null;
      currentClaims = null;
      lockScreen({ ...offlineRecordEvaluation(), reason: 'device-mismatch', needsOnline: false });
    }
    return;
  }
  if (res.revoked) {
    if (!locking) lockScreen(res.evaluation);
    return;
  }
  if (res.evaluation.locked) {
    if (locking) lockScreen(res.evaluation);
    else {
      currentEvaluation = res.evaluation;
      currentClaims = res.claims;
      lockScreen(res.evaluation);
    }
    return;
  }
  legacyMode = false;
  currentClaims = res.claims;
  currentEvaluation = res.evaluation;
  if (locking) { location.reload(); return; }
  updateLicenseInfo();
  if (record && !record.revoked && res.evaluation.nextClock) {
    record = { v: 1, token: record.token, clock: res.evaluation.nextClock };
    persistLicense(record);
  }
}

function scheduleRefresh() {
  if (window.__goldyabLicenseTimer) clearInterval(window.__goldyabLicenseTimer);
  window.__goldyabLicenseTimer = setInterval(() => { refreshIfDue(false); }, LICENSE_SYNC_RETRY_MS);
}

function startWatchdog() {
  const tick = () => {
    if (locking) return;
    const now = Date.now();
    if (legacyMode && legacyRecord) {
      const result = evaluateLegacy(legacyRecord, now);
      if (result.locked) {
        persistLegacyLegacy(result.record);
        lockScreen({
          ...offlineRecordEvaluation(),
          reason: result.reason === 'clock' ? 'clock' : 'trial-expired',
          expiresAt: result.expiresAt, offlineUntil: result.expiresAt,
          needsOnline: result.reason === 'clock',
        });
        return;
      }
      legacyRecord = result.record;
      currentEvaluation = {
        ...currentEvaluation,
        expiresAt: result.expiresAt, offlineUntil: result.expiresAt,
        remainingMs: result.remaining, remaining: result.remaining,
      };
      updateLicenseInfo();
      return;
    }
    if (!currentClaims || !record || record.revoked) return;
    const ev = evaluateLicense(currentClaims, { deviceKey, clock: record.clock, localNow: now });
    const withClaims = { ...ev, claims: currentClaims };
    if (ev.locked) {
      if (ev.nextClock) { record = { v: 1, token: record.token, clock: ev.nextClock }; persistLicense(record); }
      lockScreen(withClaims);
      return;
    }
    currentEvaluation = withClaims;
    if (ev.nextClock && (ev.nextClock.lastLocal !== record.clock.lastLocal)) {
      record = { v: 1, token: record.token, clock: ev.nextClock };
      persistLicense(record);
    }
    updateLicenseInfo();
  };
  if (watchdog) clearInterval(watchdog);
  watchdog = setInterval(tick, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { tick(); refreshIfDue(false); }
  });
  window.addEventListener('focus', () => { tick(); refreshIfDue(false); });
  window.addEventListener('pageshow', tick);
  window.addEventListener('online', () => { refreshIfDue(true); });
}

boot();
