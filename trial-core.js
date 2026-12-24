/* منطق خالص نسخه آزمایشی ۳ روزه؛ بدون وابستگی به DOM تا تست‌پذیر باشد */
export const TRIAL_DAYS = 3;
export const TRIAL_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;
export const TRIAL_KEY = 'goldyab.trial.v1';
export const TRIAL_COOKIE = 'goldyab_trial';
export const CLOCK_TOLERANCE_MS = 10 * 60 * 1000;
const MIN_START = Date.UTC(2020, 0, 1);
const MAX_START = Date.UTC(2100, 0, 1);

export function parseRecord(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(decodeURIComponent(raw)); }
    catch (e) {
      try { value = JSON.parse(raw); } catch (e2) { return null; }
    }
  }
  if (!value || typeof value !== 'object') return null;
  const start = Number(value.start);
  const last = Number(value.last);
  if (!Number.isFinite(start) || !Number.isFinite(last)) return null;
  if (start < MIN_START || start > MAX_START) return null;
  if (last < start) return null;
  return { v: 1, start, last };
}

export function serializeRecord(record) {
  return JSON.stringify({ v: 1, start: record.start, last: record.last });
}

/**
 * وضعیت نسخه آزمایشی را در زمان now حساب می‌کند.
 * - بعد از ۷۲ ساعت از اولین اجرا قفل می‌شود.
 * - اگر ساعت دستگاه بیش از ۱۰ دقیقه به عقب برگردد، قفل می‌شود تا محدودیت دور زده نشود.
 */
export function evaluateTrial(record, now) {
  const expiresAt = record.start + TRIAL_MS;
  if (!Number.isFinite(now) || now >= expiresAt) {
    return { locked: true, reason: 'expired', expiresAt, remaining: 0, record };
  }
  if (now + CLOCK_TOLERANCE_MS < record.last) {
    return { locked: true, reason: 'clock', expiresAt, remaining: 0, record };
  }
  const next = { v: 1, start: record.start, last: Math.max(record.last, now) };
  return { locked: false, reason: '', expiresAt, remaining: expiresAt - now, record: next };
}

// اگر یکی از نسخه‌های ذخیره‌شده پاک شود، قدیمی‌ترین شروع و جدیدترین بازدید حفظ می‌شود.
export function mergeRecords(records) {
  const valid = records.filter(Boolean);
  if (!valid.length) return null;
  const start = Math.min(...valid.map(r => r.start));
  const last = Math.max(...valid.map(r => r.last));
  return { v: 1, start, last: Math.max(last, start) };
}

export function formatRemaining(ms) {
  if (!(ms > 0)) return 'تمام شد';
  const totalMin = Math.ceil(ms / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  const fa = n => n.toLocaleString('fa-IR');
  if (days >= 1) return hours > 0 ? `${fa(days)} روز و ${fa(hours)} ساعت` : `${fa(days)} روز`;
  if (hours >= 1) return mins > 0 ? `${fa(hours)} ساعت و ${fa(mins)} دقیقه` : `${fa(hours)} ساعت`;
  return `${fa(Math.max(1, mins))} دقیقه`;
}

export function formatExpiryDate(ms) {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(ms));
  } catch (e) {
    return new Date(ms).toLocaleString('fa-IR');
  }
}
