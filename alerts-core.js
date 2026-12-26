/* منطق خالص هشدارهای قیمت، درصد، حباب، سود، ساعات سکوت و سابقه — بدون DOM/شبکه برای تست در Node */
export const ALERTS_VERSION = 2;
export const ALERT_COOLDOWN_MS = 10 * 60 * 1000;
export const ALERT_MAX_HISTORY = 50;
export const QUIET_DEFAULT = Object.freeze({ enabled: false, start: '23:00', end: '07:00' });

const ITEMS = ['gold', 'coin'];
const DIRS = ['hi', 'lo'];
const LIMIT_MAX = 1e12;
const RULE_IDS = ['gold-hi', 'gold-lo', 'coin-hi', 'coin-lo', 'gold-pct-up', 'gold-pct-down', 'bubble-hi', 'profit-target'];
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const TEHRAN_OFFSET_MS = 210 * 60 * 1000;

function validNumber(v, min, max) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}
function validPct(v) {
  return validNumber(v, 0.01, 100);
}
function validTimeHHMM(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
function parseMinutes(value) {
  if (!validTimeHHMM(value)) return null;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}
function faDigits(value) {
  return String(value).replace(/\d/g, d => FA_DIGITS[d]);
}
function groupFa(value) {
  const rounded = Math.round(Math.abs(value));
  const grouped = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return (value < 0 ? '−' : '') + faDigits(grouped);
}
function pctFa(value) {
  const rounded = Math.round(value * 100) / 100;
  return faDigits(String(rounded).replace('.', '٫')) + '٪';
}

export function emptyAlerts() {
  return {
    v: ALERTS_VERSION,
    gold: { hi: null, lo: null },
    coin: { hi: null, lo: null },
    pct: { up: null, down: null },
    bubble: { hi: null },
    profit: { target: null },
    quiet: { ...QUIET_DEFAULT },
    fired: {},
    lastFired: {},
    history: [],
  };
}

export function normalizeQuiet(raw) {
  const base = { ...QUIET_DEFAULT };
  if (!raw || typeof raw !== 'object') return base;
  return {
    enabled: raw.enabled === true,
    start: validTimeHHMM(raw.start) ? raw.start : base.start,
    end: validTimeHHMM(raw.end) ? raw.end : base.end,
  };
}

function normalizeHistoryEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (typeof entry.id !== 'string' || !RULE_IDS.includes(entry.id)) return null;
  if (!Number.isFinite(entry.at) || entry.at <= 0) return null;
  const title = typeof entry.title === 'string' ? entry.title.slice(0, 120) : '';
  const body = typeof entry.body === 'string' ? entry.body.slice(0, 320) : '';
  if (!body) return null;
  return {
    id: entry.id,
    kind: typeof entry.kind === 'string' ? entry.kind.slice(0, 24) : '',
    title, body,
    at: entry.at,
    price: Number.isFinite(entry.price) ? entry.price : null,
    limit: Number.isFinite(entry.limit) ? entry.limit : null,
  };
}

export function normalizeAlertsData(raw) {
  const base = emptyAlerts();
  if (!raw || typeof raw !== 'object') return base;
  for (const item of ITEMS) for (const dir of DIRS) {
    base[item][dir] = validNumber(raw[item] && raw[item][dir], 1, LIMIT_MAX) ?? null;
  }
  if (raw.pct && typeof raw.pct === 'object') {
    base.pct.up = validPct(raw.pct.up) ?? null;
    base.pct.down = validPct(raw.pct.down) ?? null;
  }
  if (raw.bubble && typeof raw.bubble === 'object') {
    base.bubble.hi = validNumber(raw.bubble.hi, 0.1, 1000) ?? null;
  }
  if (raw.profit && typeof raw.profit === 'object') {
    base.profit.target = validNumber(raw.profit.target, 1, 1e15) ?? null;
  }
  base.quiet = normalizeQuiet(raw.quiet);
  if (raw.fired && typeof raw.fired === 'object') {
    for (const id of RULE_IDS) {
      if (raw.fired[id] === true) base.fired[id] = true;
    }
  }
  if (raw.lastFired && typeof raw.lastFired === 'object') {
    for (const id of RULE_IDS) {
      const at = raw.lastFired[id];
      if (typeof at === 'number' && Number.isFinite(at) && at > 0) base.lastFired[id] = at;
    }
  }
  if (Array.isArray(raw.history)) {
    const seen = [];
    for (const entry of raw.history) {
      const clean = normalizeHistoryEntry(entry);
      if (clean) seen.push(clean);
    }
    seen.sort((a, b) => b.at - a.at);
    base.history = seen.slice(0, ALERT_MAX_HISTORY);
  }
  return base;
}

export function isQuietTime(quiet, now = Date.now()) {
  const q = normalizeQuiet(quiet);
  if (!q.enabled || !Number.isFinite(now)) return false;
  const start = parseMinutes(q.start), end = parseMinutes(q.end);
  if (start == null || end == null || start === end) return false;
  const d = new Date(now + TEHRAN_OFFSET_MS);
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes();
  return start < end ? (minutes >= start && minutes < end) : (minutes >= start || minutes < end);
}

/**
 * ارزیابی خالص قواعد هشدار. نرخ کهنه/نامعتبر قاعده را ارزیابی نمی‌کند و fired را پاک نمی‌کند.
 * در ساعات سکوت هیچ تغییری/اعلانی انجام نمی‌شود.
 */
export function evaluateAlerts(data, {
  now = Date.now(), gold = null, goldFresh = false, coin = null, coinFresh = false,
  prevGold = null, bubblePct = null, bubbleFresh = false, profit = null, profitFresh = false,
} = {}) {
  const a = normalizeAlertsData(data);
  const result = { data: a, events: [], changed: false, quietActive: false };
  if (!Number.isFinite(now)) return result;
  if (isQuietTime(a.quiet, now)) {
    result.quietActive = true;
    return result;
  }
  let changed = false;
  const events = [];
  const goldOk = goldFresh && validNumber(gold, 1, 1e12) != null;
  const coinOk = coinFresh && validNumber(coin, 1, 1e12) != null;
  const itemTitles = { gold: 'گرم ۱۸ عیار', coin: 'سکه امامی' };

  function applyRule(id, available, limit, hit, makeEvent) {
    if (!available) return;
    if (limit == null) {
      if (a.fired[id]) { delete a.fired[id]; changed = true; }
      return;
    }
    if (hit && !a.fired[id]) {
      const last = a.lastFired[id];
      const cooling = Number.isFinite(last) && last <= now && (now - last) < ALERT_COOLDOWN_MS;
      a.fired[id] = true;
      changed = true;
      if (!cooling) {
        const event = makeEvent();
        a.lastFired[id] = now;
        events.push(event);
        a.history.unshift(event);
      }
    } else if (!hit && a.fired[id]) {
      delete a.fired[id];
      changed = true;
    }
  }

  for (const item of ITEMS) {
    const available = item === 'gold' ? goldOk : coinOk;
    const price = item === 'gold' ? gold : coin;
    for (const dir of DIRS) {
      const limit = a[item][dir];
      const hit = limit != null && (dir === 'hi' ? price >= limit : price <= limit);
      applyRule(`${item}-${dir}`, available, limit, hit, () => ({
        id: `${item}-${dir}`, kind: 'price',
        title: 'طلایاب: هشدار قیمت',
        body: `${itemTitles[item]} ${dir === 'hi' ? 'به بالاتر از' : 'به پایین‌تر از'} ${groupFa(limit)} تومان رسید. قیمت فعلی: ${groupFa(price)} تومان`,
        at: now, price, limit,
      }));
    }
  }

  const prevOk = validNumber(prevGold, 1, 1e12) != null;
  const changePct = goldOk && prevOk ? ((gold - prevGold) / prevGold) * 100 : null;
  const pctAvailable = changePct != null && Number.isFinite(changePct);
  if (a.pct.up != null || a.pct.down != null || a.fired['gold-pct-up'] || a.fired['gold-pct-down']) {
    applyRule('gold-pct-up', pctAvailable, a.pct.up, pctAvailable && changePct >= a.pct.up, () => ({
      id: 'gold-pct-up', kind: 'percent',
      title: 'طلایاب: هشدار درصد',
      body: `افزایش ۲۴ ساعته گرم ۱۸ عیار به ${pctFa(changePct)} رسید. نرخ فعلی: ${groupFa(gold)} تومان`,
      at: now, price: gold, limit: a.pct.up,
    }));
    applyRule('gold-pct-down', pctAvailable, a.pct.down, pctAvailable && -changePct >= a.pct.down, () => ({
      id: 'gold-pct-down', kind: 'percent',
      title: 'طلایاب: هشدار درصد',
      body: `کاهش ۲۴ ساعته گرم ۱۸ عیار به ${pctFa(-changePct)} رسید. نرخ فعلی: ${groupFa(gold)} تومان`,
      at: now, price: gold, limit: a.pct.down,
    }));
  }

  const bubbleAvailable = bubbleFresh && typeof bubblePct === 'number' && Number.isFinite(bubblePct);
  if (a.bubble.hi != null || a.fired['bubble-hi']) {
    const limit = a.bubble.hi;
    applyRule('bubble-hi', bubbleAvailable, limit, bubbleAvailable && bubblePct >= limit, () => ({
      id: 'bubble-hi', kind: 'bubble',
      title: 'طلایاب: هشدار حباب',
      body: `حباب سکه امامی به ${pctFa(bubblePct)} رسید (آستانه: ${pctFa(limit)})${coinOk ? ` · قیمت سکه: ${groupFa(coin)} تومان` : ''}`,
      at: now, price: coinOk ? coin : null, limit,
    }));
  }

  const profitAvailable = profitFresh && typeof profit === 'number' && Number.isFinite(profit);
  if (a.profit.target != null || a.fired['profit-target']) {
    const limit = a.profit.target;
    applyRule('profit-target', profitAvailable, limit, profitAvailable && profit >= limit, () => ({
      id: 'profit-target', kind: 'profit',
      title: 'طلایاب: هشدار سود',
      body: `سود سبد فعال به ${groupFa(profit)} تومان رسید (هدف: ${groupFa(limit)} تومان)`,
      at: now, price: profit, limit,
    }));
  }

  if (a.history.length > ALERT_MAX_HISTORY) {
    a.history = a.history.slice(0, ALERT_MAX_HISTORY);
    changed = true;
  }
  result.changed = changed;
  result.events = events;
  return result;
}
