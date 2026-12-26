/* =========================================================
 * منطق خالص سبد طلای ۱۸ عیار (فاز ۷)
 * بدون DOM، بدون شبکه و بدون وابستگی npm؛ در مرورگر و Node اجرا می‌شود.
 * همه مانده‌ها از روی تراکنش‌ها بازسازی می‌شوند و هیچ ماندهٔ ذخیره‌شده‌ای مبنای محاسبه نیست.
 * ========================================================= */

export const PORTFOLIO_VERSION = 1;
export const PORTFOLIO_TYPES = Object.freeze(['buy', 'sell', 'transfer', 'fee']);
export const BACKUP_FORMAT = 'goldyab-portfolio-backup';
export const BACKUP_EXPORT_FORMAT = 'goldyab-portfolio-export';
export const BACKUP_VERSION = 1;
export const PBKDF2_ITERATIONS = 150000;
export const PIN_ITERATIONS = 100000;
export const MAX_TEXT = 200;

const EPS = 1e-9;
const MIN_AT = Date.UTC(2000, 0, 1);
const MAX_AT = Date.UTC(2100, 0, 1);

function isFiniteNumber(value, min = 0, max = Infinity) {
  return Number.isFinite(value) && value >= min && value <= max;
}
function isPositive(value) {
  return Number.isFinite(value) && value > 0;
}
function cleanText(value, max = MAX_TEXT) {
  if (value == null) return '';
  return String(value).trim().slice(0, max);
}
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function emptySecurity() {
  return { locked: false, pinSalt: null, pinHash: null, pinIterations: null };
}
function normalizePortfolio(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanText(raw.id, 64);
  const name = cleanText(raw.name, 40);
  if (!id || !name) return null;
  return { id, name, createdAt: isFiniteNumber(raw.createdAt, 0) ? raw.createdAt : 0 };
}
function normalizeSecurity(raw) {
  if (!raw || typeof raw !== 'object') return emptySecurity();
  const hasPin = typeof raw.pinSalt === 'string' && raw.pinSalt.length > 0 &&
    typeof raw.pinHash === 'string' && raw.pinHash.length > 0 &&
    isFiniteNumber(raw.pinIterations, 1000, 1000000);
  if (!hasPin) return emptySecurity();
  return {
    locked: raw.locked === true,
    pinSalt: raw.pinSalt,
    pinHash: raw.pinHash,
    pinIterations: Math.floor(raw.pinIterations),
  };
}

export function newId(prefix = 'p') {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return prefix + '-' + globalThis.crypto.randomUUID();
  }
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function createEmptyDb() {
  return {
    v: PORTFOLIO_VERSION,
    activeId: null,
    portfolios: [],
    transactions: [],
    security: emptySecurity(),
  };
}

/** نرمال‌سازی یک تراکنش؛ در صورت نامعتبر بودن null برمی‌گرداند. */
function normalizeTransaction(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = raw.type;
  if (!PORTFOLIO_TYPES.includes(type)) return null;
  const id = cleanText(raw.id, 80);
  if (!id) return null;
  const at = raw.at;
  if (!isFiniteNumber(at, MIN_AT, MAX_AT)) return null;
  const base = { id, type, at };
  const note = cleanText(raw.note, MAX_TEXT);
  if (note) base.note = note;
  if (type === 'transfer') {
    const fromId = cleanText(raw.fromId, 64);
    const toId = cleanText(raw.toId, 64);
    const weight = raw.weight;
    const fee = raw.fee == null ? 0 : raw.fee;
    if (!fromId || !toId || fromId === toId || !isPositive(weight) || !isFiniteNumber(fee, 0)) return null;
    base.fromId = fromId; base.toId = toId; base.weight = weight;
    if (fee > 0) base.fee = fee;
    return base;
  }
  const portfolioId = cleanText(raw.portfolioId, 64);
  if (!portfolioId) return null;
  base.portfolioId = portfolioId;
  if (type === 'fee') {
    const amount = raw.amount;
    if (!isPositive(amount)) return null;
    base.amount = amount;
    return base;
  }
  const weight = raw.weight;
  const pricePerGram = raw.pricePerGram;
  const fee = raw.fee == null ? 0 : raw.fee;
  if (!isPositive(weight) || !isFiniteNumber(pricePerGram, 0) || !isFiniteNumber(fee, 0)) return null;
  base.weight = weight; base.pricePerGram = pricePerGram;
  if (fee > 0) base.fee = fee;
  const invoiceNo = cleanText(raw.invoiceNo, 40);
  const party = cleanText(raw.party, 80);
  if (invoiceNo) base.invoiceNo = invoiceNo;
  if (party) base.party = party;
  return base;
}

/** بررسی ساختار DB و برگرداندن نسخه پاک (بدون security) یا خطا */
function validateAndCleanDb(raw, { keepSecurity = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'invalid_backup' };
  if (Number(raw.v) !== PORTFOLIO_VERSION) return { ok: false, error: 'unsupported_version' };
  if (!Array.isArray(raw.portfolios) || !Array.isArray(raw.transactions)) return { ok: false, error: 'invalid_backup' };
  if (raw.portfolios.length > 100 || raw.transactions.length > 50000) return { ok: false, error: 'too_large' };
  const portfolios = [];
  const ids = new Set();
  for (const item of raw.portfolios) {
    const p = normalizePortfolio(item);
    if (!p || ids.has(p.id)) return { ok: false, error: 'invalid_portfolio' };
    ids.add(p.id); portfolios.push(p);
  }
  if (!portfolios.length) return { ok: false, error: 'no_portfolios' };
  const transactions = [];
  const txIds = new Set();
  const invoiceKeys = new Set();
  for (const item of raw.transactions) {
    const tx = normalizeTransaction(item);
    if (!tx || txIds.has(tx.id)) return { ok: false, error: 'invalid_or_duplicate_transaction' };
    txIds.add(tx.id);
    if (tx.type === 'buy' || tx.type === 'sell') {
      if (!ids.has(tx.portfolioId)) return { ok: false, error: 'unknown_portfolio' };
      if (tx.invoiceNo) {
        const key = tx.portfolioId + '\u0000' + tx.invoiceNo;
        if (invoiceKeys.has(key)) return { ok: false, error: 'duplicate_invoice' };
        invoiceKeys.add(key);
      }
    } else if (tx.type === 'transfer') {
      if (!ids.has(tx.fromId) || !ids.has(tx.toId) || tx.fromId === tx.toId) return { ok: false, error: 'unknown_portfolio' };
    } else if (!ids.has(tx.portfolioId)) {
      return { ok: false, error: 'unknown_portfolio' };
    }
    transactions.push(tx);
  }
  const db = {
    v: PORTFOLIO_VERSION,
    activeId: ids.has(raw.activeId) ? raw.activeId : (portfolios[0] ? portfolios[0].id : null),
    portfolios,
    transactions,
    security: keepSecurity ? normalizeSecurity(raw.security) : emptySecurity(),
  };
  const replay = replayPortfolioDb(db);
  if (!replay.ok) return { ok: false, error: replay.error };
  return { ok: true, db };
}

/** برای بارگذاری از حافظه: داده خراب یا نامعتبر → DB خالی امن */
export function normalizePortfolioDb(raw) {
  const result = validateAndCleanDb(raw, { keepSecurity: true });
  return result.ok ? result.db : createEmptyDb();
}

/** بررسی DB ذخیره‌شده/ورودی؛ در صورت معتبر بودن DB پاک برمی‌گرداند */
export function parsePortfolioDb(raw) {
  return validateAndCleanDb(raw, { keepSecurity: true });
}

export function addPortfolio(db, { name, id, createdAt } = {}) {
  if (!db || db.security && db.security.locked) return { ok: false, error: 'locked' };
  const next = clone(db);
  const cleanName = cleanText(name, 40);
  if (!cleanName) return { ok: false, error: 'invalid_name' };
  const portfolioId = cleanText(id, 64) || newId('p');
  if (next.portfolios.some(p => p.id === portfolioId)) return { ok: false, error: 'duplicate_portfolio' };
  const portfolio = { id: portfolioId, name: cleanName, createdAt: isFiniteNumber(createdAt, 0) ? createdAt : Date.now() };
  next.portfolios.push(portfolio);
  if (!next.activeId) next.activeId = portfolioId;
  return { ok: true, db: next, portfolio };
}

export function setActivePortfolio(db, portfolioId) {
  if (!db || !db.portfolios.some(p => p.id === portfolioId)) return { ok: false, error: 'unknown_portfolio' };
  const next = clone(db);
  next.activeId = portfolioId;
  return { ok: true, db: next };
}

function sortedTransactions(transactions) {
  return transactions
    .map((tx, index) => ({ tx, index }))
    .sort((a, b) => (a.tx.at - b.tx.at) || (a.index - b.index))
    .map(item => item.tx);
}

/**
 * بازسازی مانده همه سبدها از روی تراکنش‌ها.
 * میانگین موزون خرید: هزینه کل (قیمت خرید + هزینه خرید) ÷ وزن.
 * فروش: هزینه وزن فروخته‌شده به میانگین موزون کسر و سود محقق‌شده ثبت می‌شود.
 * انتقال: وزن و بهای تمام‌شده به میانگین موزون مبدأ از مبدأ کم و به مقصد اضافه می‌شود؛ هزینه انتقال به بهای مقصد اضافه می‌شود.
 * هزینه: از سود محقق‌شده کم می‌شود.
 */
export function replayPortfolioDb(db) {
  const balances = new Map();
  if (!db || !Array.isArray(db.portfolios) || !Array.isArray(db.transactions)) {
    return { ok: false, error: 'invalid_db', balances };
  }
  for (const p of db.portfolios) {
    balances.set(p.id, {
      id: p.id, name: p.name, weight: 0, cost: 0,
      realizedProfit: 0, totalFees: 0, expenses: 0,
      buyWeight: 0, sellWeight: 0, txCount: 0,
    });
  }
  for (const tx of sortedTransactions(db.transactions)) {
    if (tx.type === 'buy' || tx.type === 'sell' || tx.type === 'fee') {
      const st = balances.get(tx.portfolioId);
      if (!st) return { ok: false, error: 'unknown_portfolio', balances };
      if (tx.type === 'buy') {
        st.cost += tx.weight * tx.pricePerGram + (tx.fee || 0);
        st.weight += tx.weight;
        st.buyWeight += tx.weight;
        st.totalFees += tx.fee || 0;
        st.txCount += 1;
      } else if (tx.type === 'sell') {
        if (st.weight + EPS < tx.weight) return { ok: false, error: 'insufficient_weight', portfolioId: tx.portfolioId, transactionId: tx.id, balances };
        const avg = st.weight > 0 ? st.cost / st.weight : 0;
        const costOut = avg * tx.weight;
        const proceeds = tx.weight * tx.pricePerGram - (tx.fee || 0);
        st.weight -= tx.weight;
        st.cost -= costOut;
        if (st.weight <= EPS) { st.weight = 0; st.cost = 0; }
        if (Math.abs(st.cost) < 1e-6) st.cost = 0;
        st.realizedProfit += proceeds - costOut;
        st.totalFees += tx.fee || 0;
        st.sellWeight += tx.weight;
        st.txCount += 1;
      } else {
        st.expenses += tx.amount;
        st.realizedProfit -= tx.amount;
        st.totalFees += tx.amount;
        st.txCount += 1;
      }
    } else if (tx.type === 'transfer') {
      const from = balances.get(tx.fromId);
      const to = balances.get(tx.toId);
      if (!from || !to) return { ok: false, error: 'unknown_portfolio', balances };
      if (from.weight + EPS < tx.weight) return { ok: false, error: 'insufficient_weight', portfolioId: tx.fromId, transactionId: tx.id, balances };
      const avg = from.weight > 0 ? from.cost / from.weight : 0;
      const costOut = avg * tx.weight;
      from.weight -= tx.weight;
      from.cost -= costOut;
      if (from.weight <= EPS) { from.weight = 0; from.cost = 0; }
      if (Math.abs(from.cost) < 1e-6) from.cost = 0;
      to.weight += tx.weight;
      to.cost += costOut + (tx.fee || 0);
      from.totalFees += tx.fee || 0;
      from.txCount += 1;
      to.txCount += 1;
    } else {
      return { ok: false, error: 'invalid_transaction', balances };
    }
  }
  return { ok: true, balances };
}

function summarizeState(st, geram18) {
  const avgCostPerGram = st.weight > 0 ? st.cost / st.weight : 0;
  const hasRate = isPositive(geram18);
  const currentValue = hasRate ? st.weight * geram18 : null;
  const unrealizedProfit = hasRate ? currentValue - st.cost : null;
  const totalProfit = hasRate ? st.realizedProfit + unrealizedProfit : null;
  return {
    ...st,
    avgCostPerGram,
    currentValue,
    unrealizedProfit,
    totalProfit,
  };
}

export function computePortfolio(db, portfolioId, geram18) {
  const replay = replayPortfolioDb(db);
  if (!replay.ok) return { ok: false, error: replay.error };
  const st = replay.balances.get(portfolioId);
  if (!st) return { ok: false, error: 'unknown_portfolio' };
  return { ok: true, ...summarizeState(st, geram18) };
}

export function computeAllPortfolios(db, geram18) {
  const replay = replayPortfolioDb(db);
  if (!replay.ok) return { ok: false, error: replay.error };
  const items = [];
  const totals = {
    weight: 0, cost: 0, currentValue: 0, realizedProfit: 0,
    unrealizedProfit: 0, totalProfit: 0, totalFees: 0, expenses: 0, txCount: 0,
  };
  let hasRate = false;
  for (const st of replay.balances.values()) {
    const summary = summarizeState(st, geram18);
    if (summary.currentValue != null) {
      hasRate = true;
      totals.currentValue += summary.currentValue;
      totals.unrealizedProfit += summary.unrealizedProfit;
      totals.totalProfit += summary.totalProfit;
    }
    totals.weight += summary.weight;
    totals.cost += summary.cost;
    totals.realizedProfit += summary.realizedProfit;
    totals.totalFees += summary.totalFees;
    totals.expenses += summary.expenses;
    totals.txCount += summary.txCount;
    items.push({ ok: true, ...summary });
  }
  if (!hasRate) {
    totals.currentValue = null; totals.unrealizedProfit = null; totals.totalProfit = null;
  }
  return { ok: true, items, totals };
}

/**
 * افزودن تراکنش با اعتبارسنجی کامل و رد فروش/انتقال بیش از موجودی، شناسه تکراری و فاکتور تکراری.
 * ورودی: { id?, type, at?, portfolioId? | fromId/toId, weight?, pricePerGram?, fee?, amount?, invoiceNo?, party?, note? }
 */
export function addTransaction(db, raw) {
  if (!db || db.security && db.security.locked) return { ok: false, error: 'locked' };
  const next = clone(db);
  const candidate = normalizeTransaction({
    ...raw,
    id: cleanText(raw && raw.id, 80) || newId('tx'),
    at: raw && raw.at != null ? raw.at : Date.now(),
  });
  if (!candidate) return { ok: false, error: 'invalid_input' };
  if (next.transactions.some(tx => tx.id === candidate.id)) return { ok: false, error: 'duplicate_id' };
  const portfolioIds = new Set(next.portfolios.map(p => p.id));
  if (candidate.type === 'transfer') {
    if (!portfolioIds.has(candidate.fromId) || !portfolioIds.has(candidate.toId) || candidate.fromId === candidate.toId) {
      return { ok: false, error: 'unknown_portfolio' };
    }
  } else if (!portfolioIds.has(candidate.portfolioId)) {
    return { ok: false, error: 'unknown_portfolio' };
  }
  if ((candidate.type === 'buy' || candidate.type === 'sell') && candidate.invoiceNo) {
    const duplicateInvoice = next.transactions.some(tx =>
      (tx.type === 'buy' || tx.type === 'sell') &&
      tx.portfolioId === candidate.portfolioId && tx.invoiceNo === candidate.invoiceNo);
    if (duplicateInvoice) return { ok: false, error: 'duplicate_invoice' };
  }
  next.transactions.push(candidate);
  const replay = replayPortfolioDb(next);
  if (!replay.ok) return { ok: false, error: replay.error, portfolioId: replay.portfolioId, transactionId: replay.transactionId };
  return { ok: true, db: next, transaction: candidate };
}

export function listTransactions(db, portfolioId) {
  if (!db || !Array.isArray(db.transactions)) return [];
  const list = db.transactions
    .map((tx, index) => ({ tx, index }))
    .filter(({ tx }) => tx.portfolioId === portfolioId || tx.fromId === portfolioId || tx.toId === portfolioId)
    .sort((a, b) => (b.tx.at - a.tx.at) || (b.index - a.index))
    .map(item => item.tx);
  return list;
}

export function listInvoices(db, portfolioId) {
  if (!db || !Array.isArray(db.transactions)) return [];
  return db.transactions
    .filter(tx => (tx.type === 'buy' || tx.type === 'sell') && tx.portfolioId === portfolioId && tx.invoiceNo)
    .map((tx, index) => ({ tx, index }))
    .sort((a, b) => (b.tx.at - a.tx.at) || (b.index - a.index))
    .map(item => item.tx);
}

/** ساخت جزئیات فاکتور یک تراکنش خرید/فروش */
export function buildInvoice(db, transactionId) {
  if (!db || !Array.isArray(db.transactions)) return { ok: false, error: 'invalid_db' };
  const tx = db.transactions.find(t => t.id === transactionId);
  if (!tx) return { ok: false, error: 'unknown_transaction' };
  if (tx.type !== 'buy' && tx.type !== 'sell') return { ok: false, error: 'not_invoiceable' };
  const portfolio = db.portfolios.find(p => p.id === tx.portfolioId);
  const amount = tx.weight * tx.pricePerGram;
  const fee = tx.fee || 0;
  return {
    ok: true,
    id: tx.id,
    invoiceNo: tx.invoiceNo || '',
    party: tx.party || '',
    portfolioId: tx.portfolioId,
    portfolioName: portfolio ? portfolio.name : '',
    type: tx.type,
    at: tx.at,
    weight: tx.weight,
    pricePerGram: tx.pricePerGram,
    amount,
    fee,
    total: tx.type === 'buy' ? amount + fee : amount - fee,
    note: tx.note || '',
  };
}

/** خروجی JSON بدون قفل/رمز؛ برای پشتیبان ساده و بازیابی */
export function serializePortfolioExport(db) {
  const clean = validateAndCleanDb({ ...db, v: PORTFOLIO_VERSION }, { keepSecurity: false });
  if (!clean.ok) throw new Error(clean.error);
  return JSON.stringify({
    format: BACKUP_EXPORT_FORMAT,
    v: BACKUP_VERSION,
    activeId: clean.db.activeId,
    portfolios: clean.db.portfolios,
    transactions: clean.db.transactions,
  }, null, 2);
}

export function parsePortfolioImport(text) {
  let raw;
  try { raw = JSON.parse(String(text)); }
  catch (e) { return { ok: false, error: 'invalid_json' }; }
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'invalid_backup' };
  if (raw.format && raw.format !== BACKUP_EXPORT_FORMAT) return { ok: false, error: 'invalid_format' };
  if (raw.v != null && Number(raw.v) !== BACKUP_VERSION) return { ok: false, error: 'unsupported_version' };
  const result = validateAndCleanDb({ v: PORTFOLIO_VERSION, activeId: raw.activeId, portfolios: raw.portfolios, transactions: raw.transactions }, { keepSecurity: false });
  if (!result.ok) return result;
  return { ok: true, db: result.db };
}

/* ---------- رمزنگاری پشتیبان (Web Crypto: PBKDF2-SHA256 + AES-GCM) ---------- */
function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
function base64ToBytes(text) {
  const binary = atob(String(text));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function getSubtle() {
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) throw new Error('crypto_unavailable');
  return subtle;
}
function randomBytes(length) {
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}
async function deriveAesKey(passphrase, salt, iterations) {
  const subtle = getSubtle();
  const material = await subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptPortfolioBackup(db, passphrase, opts = {}) {
  const pass = String(passphrase == null ? '' : passphrase);
  if (pass.length < 4) return { ok: false, error: 'weak_passphrase' };
  const iterations = Math.floor(opts.iterations || PBKDF2_ITERATIONS);
  if (!isFiniteNumber(iterations, 1000, 1000000)) return { ok: false, error: 'invalid_iterations' };
  let plain;
  try { plain = serializePortfolioExport(db); }
  catch (e) { return { ok: false, error: 'invalid_db' }; }
  try {
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const key = await deriveAesKey(pass, salt, iterations);
    const cipher = await getSubtle().encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain));
    const envelope = {
      format: BACKUP_FORMAT,
      v: BACKUP_VERSION,
      kdf: 'PBKDF2-SHA256',
      iterations,
      cipher: 'AES-GCM',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      data: bytesToBase64(new Uint8Array(cipher)),
    };
    return { ok: true, text: JSON.stringify(envelope) };
  } catch (e) {
    return { ok: false, error: 'encrypt_failed' };
  }
}

export async function decryptPortfolioBackup(text, passphrase) {
  const pass = String(passphrase == null ? '' : passphrase);
  if (pass.length < 4) return { ok: false, error: 'weak_passphrase' };
  let envelope;
  try { envelope = JSON.parse(String(text)); }
  catch (e) { return { ok: false, error: 'invalid_backup' }; }
  if (!envelope || envelope.format !== BACKUP_FORMAT || Number(envelope.v) !== BACKUP_VERSION ||
      envelope.kdf !== 'PBKDF2-SHA256' || envelope.cipher !== 'AES-GCM' ||
      !isFiniteNumber(envelope.iterations, 1000, 1000000) ||
      typeof envelope.salt !== 'string' || typeof envelope.iv !== 'string' || typeof envelope.data !== 'string') {
    return { ok: false, error: 'invalid_backup' };
  }
  let plain;
  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const data = base64ToBytes(envelope.data);
    if (iv.length !== 12 || salt.length < 8) return { ok: false, error: 'invalid_backup' };
    const key = await deriveAesKey(pass, salt, Math.floor(envelope.iterations));
    const decrypted = await getSubtle().decrypt({ name: 'AES-GCM', iv }, key, data);
    plain = new TextDecoder().decode(decrypted);
  } catch (e) {
    return { ok: false, error: 'wrong_password' };
  }
  const parsed = parsePortfolioImport(plain);
  if (!parsed.ok) return { ok: false, error: 'invalid_data' };
  return parsed;
}

/* ---------- قفل سبدها با PIN (PBKDF2-SHA256؛ PIN خام ذخیره نمی‌شود) ---------- */
async function derivePinHash(pin, salt, iterations) {
  const subtle = getSubtle();
  const material = await subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material, 256);
  return bytesToBase64(new Uint8Array(bits));
}
function validPin(pin) {
  return typeof pin === 'string' && /^\d{4,12}$/.test(pin);
}
export async function setPortfolioPin(db, pin, opts = {}) {
  if (!db || db.security && db.security.locked) return { ok: false, error: 'locked' };
  if (!validPin(pin)) return { ok: false, error: 'invalid_pin' };
  const iterations = Math.floor(opts.iterations || PIN_ITERATIONS);
  if (!isFiniteNumber(iterations, 1000, 1000000)) return { ok: false, error: 'invalid_iterations' };
  try {
    const salt = randomBytes(16);
    const hash = await derivePinHash(pin, salt, iterations);
    const next = clone(db);
    next.security = { locked: false, pinSalt: bytesToBase64(salt), pinHash: hash, pinIterations: iterations };
    return { ok: true, db: next };
  } catch (e) {
    return { ok: false, error: 'crypto_unavailable' };
  }
}
export function lockPortfolio(db) {
  if (!db || !db.security || !db.security.pinHash) return { ok: false, error: 'no_pin' };
  const next = clone(db);
  next.security.locked = true;
  return { ok: true, db: next };
}
export async function unlockPortfolio(db, pin) {
  if (!db || !db.security || !db.security.locked) return { ok: true, db };
  if (!validPin(pin) || !db.security.pinHash) return { ok: false, error: 'wrong_pin' };
  try {
    const salt = base64ToBytes(db.security.pinSalt);
    const hash = await derivePinHash(pin, salt, Math.floor(db.security.pinIterations));
    if (hash !== db.security.pinHash) return { ok: false, error: 'wrong_pin' };
    const next = clone(db);
    next.security.locked = false;
    return { ok: true, db: next };
  } catch (e) {
    return { ok: false, error: 'crypto_unavailable' };
  }
}
