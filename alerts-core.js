/* منطق خالص خواندن/اعتبارسنجی هشدارهای ذخیره‌شده — بدون DOM برای تست در Node */
const ITEMS = ['gold', 'coin'];
const DIRS = ['hi', 'lo'];
const LIMIT_MAX = 1e12;

function validNumber(v, min, max) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}

export function emptyAlerts() {
  return { gold: { hi: null, lo: null }, coin: { hi: null, lo: null }, fired: {} };
}

export function normalizeAlertsData(raw) {
  const base = emptyAlerts();
  if (!raw || typeof raw !== 'object') return base;
  for (const item of ITEMS) for (const dir of DIRS) {
    base[item][dir] = validNumber(raw[item] && raw[item][dir], 1, LIMIT_MAX) ?? null;
  }
  if (raw.fired && typeof raw.fired === 'object') base.fired = { ...raw.fired };
  return base;
}
