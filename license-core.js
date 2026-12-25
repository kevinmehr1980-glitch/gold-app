/* منطق خالص مجوز امضاشده، زمان سرور/مهلت آفلاین و خروجی داده شخصی — بدون DOM و قابل تست با Node */
export const LICENSE_VERSION = 1;
export const LICENSE_TYP = 'goldyab-license';
export const LICENSE_TOKEN_PREFIX = 'gl1';
export const LICENSE_RECORD_KEY = 'goldyab.license.v1';
export const LICENSE_COOKIE = 'goldyab_license';
export const LICENSE_REFRESH_MS = 6 * 60 * 60 * 1000;
export const LICENSE_SYNC_RETRY_MS = 15 * 60 * 1000;
export const LICENSE_CLOCK_TOLERANCE_MS = 10 * 60 * 1000;
export const LICENSE_MAX_GRACE_MS = 30 * 24 * 60 * 60 * 1000;
export const LICENSE_MIN_TIME = Date.UTC(2020, 0, 1);
export const LICENSE_MAX_TIME = Date.UTC(2100, 0, 1);
export const PERSONAL_DATA_PREFIX = 'goldyab.';
const MAX_TOKEN_LENGTH = 8192;
const keyCache = new Map();

export function isValidDeviceId(value) {
  return typeof value === 'string' && /^[0-9a-f]{8,64}$/.test(value);
}

export function normalizeDeviceId(value) {
  if (typeof value !== 'string') return null;
  const id = value.trim().toLowerCase();
  return isValidDeviceId(id) ? id : null;
}

export function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]*$/.test(text)) return null;
  const pad = '='.repeat((4 - text.length % 4) % 4);
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch (e) { return null; }
}

function utf8Encode(text) { return new TextEncoder().encode(text); }
function utf8Decode(bytes) { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }

export async function sha256Hex(text) {
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) throw new Error('crypto_unavailable');
  const digest = await subtle.digest('SHA-256', utf8Encode(String(text)));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export async function deviceKeyFromId(deviceId) {
  const id = normalizeDeviceId(deviceId);
  if (!id) return null;
  return sha256Hex(id);
}

export function parseLicenseToken(token) {
  if (typeof token !== 'string' || token.length < 8 || token.length > MAX_TOKEN_LENGTH) {
    return { error: 'format' };
  }
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== LICENSE_TOKEN_PREFIX) return { error: 'format' };
  const payloadBytes = base64UrlToBytes(parts[1]);
  const signature = base64UrlToBytes(parts[2]);
  if (!payloadBytes || !payloadBytes.length || !signature || signature.length < 64 || signature.length > 512) {
    return { error: 'format' };
  }
  let claims;
  try { claims = JSON.parse(utf8Decode(payloadBytes)); } catch (e) { return { error: 'payload' }; }
  if (!claims || typeof claims !== 'object' || Array.isArray(claims)) return { error: 'payload' };
  return { payloadSegment: `${parts[0]}.${parts[1]}`, signature, claims };
}

function decodePublicKey(publicKey) {
  if (!publicKey) return null;
  if (publicKey instanceof Uint8Array) return publicKey;
  if (publicKey instanceof ArrayBuffer) return new Uint8Array(publicKey);
  if (typeof publicKey !== 'string') return null;
  const cleaned = publicKey
    .replace(/-----BEGIN PUBLIC KEY-----/g, '')
    .replace(/-----END PUBLIC KEY-----/g, '')
    .replace(/\s+/g, '');
  if (!cleaned || !/^[A-Za-z0-9+/=]+$/.test(cleaned)) return null;
  const bytes = base64UrlToBytes(cleaned.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
  return bytes && bytes.length ? bytes : null;
}

async function importVerifyKey(publicKey) {
  const der = decodePublicKey(publicKey);
  if (!der) throw new Error('bad_public_key');
  const cacheKey = bytesToBase64Url(der);
  if (keyCache.has(cacheKey)) return keyCache.get(cacheKey);
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) throw new Error('crypto_unavailable');
  const promise = subtle.importKey('spki', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  keyCache.set(cacheKey, promise);
  return promise;
}

export async function verifyLicenseToken(token, publicKey) {
  const parsed = parseLicenseToken(token);
  if (parsed.error) return { ok: false, reason: parsed.error, claims: null };
  try {
    const key = await importVerifyKey(publicKey);
    const subtle = globalThis.crypto.subtle;
    const ok = await subtle.verify('RSASSA-PKCS1-v1_5', key, parsed.signature, utf8Encode(parsed.payloadSegment));
    if (!ok) return { ok: false, reason: 'signature', claims: null };
    return { ok: true, reason: '', claims: parsed.claims };
  } catch (e) {
    return { ok: false, reason: 'signature', claims: null };
  }
}

export function validateLicenseClaims(claims, deviceKey) {
  if (!claims || typeof claims !== 'object' || Array.isArray(claims)) return 'invalid-claims';
  if (claims.v !== LICENSE_VERSION || claims.typ !== LICENSE_TYP) return 'invalid-claims';
  if (claims.plan !== 'trial' && claims.plan !== 'full') return 'invalid-claims';
  if (typeof claims.lid !== 'string' || !/^[A-Za-z0-9:_-]{4,128}$/.test(claims.lid)) return 'invalid-claims';
  if (typeof claims.sub !== 'string' || !/^[0-9a-f]{64}$/.test(claims.sub)) return 'invalid-claims';
  for (const key of ['iat', 'exp']) {
    if (!Number.isSafeInteger(claims[key]) || claims[key] < LICENSE_MIN_TIME || claims[key] > LICENSE_MAX_TIME) {
      return 'invalid-claims';
    }
  }
  if (!Number.isSafeInteger(claims.graceMs) || claims.graceMs < 0 || claims.graceMs > LICENSE_MAX_GRACE_MS) {
    return 'invalid-claims';
  }
  if (typeof deviceKey !== 'string' || !/^[0-9a-f]{64}$/.test(deviceKey) || claims.sub !== deviceKey) {
    return 'device-mismatch';
  }
  return null;
}

export function parseLicenseClock(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(decodeURIComponent(raw)); }
    catch (e) {
      try { value = JSON.parse(raw); } catch (e2) { return null; }
    }
  }
  if (!value || typeof value !== 'object') return null;
  if (value.v !== 1) return null;
  const anchorServer = Number(value.anchorServer);
  const anchorLocal = Number(value.anchorLocal);
  const lastLocal = Number(value.lastLocal);
  if (![anchorServer, anchorLocal, lastLocal].every(Number.isFinite)) return null;
  if (anchorServer < LICENSE_MIN_TIME || anchorServer > LICENSE_MAX_TIME) return null;
  if (anchorLocal < LICENSE_MIN_TIME || anchorLocal > LICENSE_MAX_TIME) return null;
  if (lastLocal < LICENSE_MIN_TIME || lastLocal > LICENSE_MAX_TIME) return null;
  if (lastLocal < anchorLocal) return null;
  return { v: 1, anchorServer, anchorLocal, lastLocal };
}

export function createLicenseClock(claims, localNow, prevClock = null) {
  if (!claims || !Number.isFinite(claims.iat) || !Number.isFinite(localNow)) return null;
  if (localNow < LICENSE_MIN_TIME || localNow > LICENSE_MAX_TIME) return null;
  const prev = parseLicenseClock(prevClock);
  return {
    v: 1,
    anchorServer: claims.iat,
    anchorLocal: localNow,
    lastLocal: Math.max(localNow, prev ? prev.lastLocal : 0),
  };
}

export function evaluateLicense(claims, options = {}) {
  const { deviceKey, clock, localNow } = options;
  const claimError = validateLicenseClaims(claims, deviceKey);
  if (claimError) {
    const reason = claimError === 'device-mismatch' ? 'device-mismatch' : 'invalid-license';
    return {
      locked: true, state: 'invalid', valid: false, reason, plan: null, lid: null,
      expiresAt: 0, offlineUntil: 0, remainingMs: 0, serverNow: 0, nextClock: null,
      needsOnline: claimError !== 'device-mismatch',
    };
  }
  const base = {
    plan: claims.plan, lid: claims.lid, expiresAt: claims.exp,
    offlineUntil: claims.iat + claims.graceMs,
  };
  if (!Number.isFinite(localNow) || localNow < LICENSE_MIN_TIME || localNow > LICENSE_MAX_TIME) {
    return { ...base, locked: true, state: 'locked', valid: false, reason: 'clock', remainingMs: 0, serverNow: 0, nextClock: null, needsOnline: true };
  }
  const c = parseLicenseClock(clock);
  if (!c || c.anchorServer !== claims.iat) {
    return { ...base, locked: true, state: 'locked', valid: false, reason: 'clock', remainingMs: 0, serverNow: 0, nextClock: null, needsOnline: true };
  }
  const lastLocal = Math.max(c.lastLocal, localNow);
  const nextClock = { v: 1, anchorServer: claims.iat, anchorLocal: c.anchorLocal, lastLocal };
  if (localNow + LICENSE_CLOCK_TOLERANCE_MS < c.lastLocal) {
    return { ...base, locked: true, state: 'locked', valid: false, reason: 'clock', remainingMs: 0, serverNow: 0, nextClock, needsOnline: true };
  }
  const elapsed = Math.max(0, localNow - c.anchorLocal);
  const serverNow = claims.iat + elapsed;
  const offlineUntil = base.offlineUntil;
  const deadline = Math.min(claims.exp, offlineUntil);
  if (serverNow >= claims.exp) {
    const reason = claims.plan === 'trial' ? 'trial-expired' : 'expired';
    return { ...base, locked: true, state: 'expired', valid: false, reason, remainingMs: 0, serverNow, nextClock, needsOnline: false };
  }
  if (serverNow >= offlineUntil) {
    return { ...base, locked: true, state: 'offline', valid: false, reason: 'offline-grace', remainingMs: 0, serverNow, nextClock, needsOnline: true };
  }
  return {
    ...base, locked: false, state: 'active', valid: true, reason: '', remainingMs: deadline - serverNow,
    serverNow, nextClock, needsOnline: false,
  };
}

export function parseLicenseRecord(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(decodeURIComponent(raw)); }
    catch (e) {
      try { value = JSON.parse(raw); } catch (e2) { return null; }
    }
  }
  if (!value || typeof value !== 'object') return null;
  if (value.v !== 1) return null;
  if (value.revoked === true) {
    const at = Number(value.at);
    if (!Number.isFinite(at) || at < LICENSE_MIN_TIME || at > LICENSE_MAX_TIME) return null;
    return { v: 1, revoked: true, at };
  }
  if (typeof value.token !== 'string') return null;
  const clock = parseLicenseClock(value.clock);
  if (!clock) return null;
  return { v: 1, token: value.token, clock };
}

export function serializeLicenseRecord(record) {
  if (record && record.revoked === true) {
    return JSON.stringify({ v: 1, revoked: true, at: record.at });
  }
  return JSON.stringify({
    v: 1,
    token: record.token,
    clock: {
      v: 1, anchorServer: record.clock.anchorServer,
      anchorLocal: record.clock.anchorLocal, lastLocal: record.clock.lastLocal,
    },
  });
}

export function createRevokedRecord(at) {
  return { v: 1, revoked: true, at };
}

export function mergeLicenseRecords(records) {
  const valid = (records || []).map(parseLicenseRecord).filter(Boolean);
  if (!valid.length) return null;
  const revoked = valid.filter(r => r.revoked);
  const tokens = valid.filter(r => !r.revoked && r.token);
  const pickToken = () => {
    if (!tokens.length) return null;
    let best = null, bestIat = -1;
    for (const record of tokens) {
      const parsed = parseLicenseToken(record.token);
      const iat = parsed && !parsed.error && Number.isFinite(parsed.claims.iat) ? parsed.claims.iat : -1;
      if (!best || iat > bestIat || (iat === bestIat && record.clock.lastLocal > best.clock.lastLocal)) {
        best = record; bestIat = iat;
      }
    }
    return best ? { record: best, iat: bestIat } : null;
  };
  const tokenPick = pickToken();
  if (revoked.length) {
    const newestRevoked = revoked.reduce((a, b) => (b.at > a.at ? b : a));
    if (!tokenPick || tokenPick.iat < newestRevoked.at) return newestRevoked;
  }
  if (!tokenPick) return null;
  const lastLocal = Math.max(...tokens.map(r => r.clock.lastLocal));
  const chosen = tokenPick.record;
  return {
    v: 1, token: chosen.token,
    clock: {
      v: 1, anchorServer: chosen.clock.anchorServer,
      anchorLocal: chosen.clock.anchorLocal, lastLocal,
    },
  };
}

export function collectPersonalData(snapshot) {
  const out = {};
  if (!snapshot || typeof snapshot !== 'object') return out;
  for (const key of Object.keys(snapshot).sort()) {
    if (!key.startsWith(PERSONAL_DATA_PREFIX)) continue;
    const raw = snapshot[key];
    if (typeof raw !== 'string') { out[key] = raw; continue; }
    try { out[key] = JSON.parse(raw); } catch (e) { out[key] = raw; }
  }
  return out;
}

export function buildPersonalDataExport(snapshot, now = Date.now()) {
  const ms = Number.isFinite(now) ? now : Date.now();
  return {
    app: 'goldyab',
    kind: 'personal-data-export',
    version: 1,
    exportedAt: new Date(ms).toISOString(),
    data: collectPersonalData(snapshot),
  };
}

export function personalDataFilename(now = Date.now()) {
  const ms = Number.isFinite(now) ? now : Date.now();
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `goldyab-data-${y}-${m}-${day}.json`;
}
