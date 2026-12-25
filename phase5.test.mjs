/* تست‌های فاز ۵: مجوز امضاشده، زمان سرور/مهلت آفلاین، انقضا، انتقال دستگاه، داده شخصی و قرارداد سرور — Node */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateKeyPairSync, sign as cryptoSign, webcrypto } from 'node:crypto';
import * as L from './license-core.js';
import { LICENSE_PUBLIC_KEY, LICENSE_URL } from './config.js';

if (!globalThis.crypto || !globalThis.crypto.subtle) globalThis.crypto = webcrypto;

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(resolve(ROOT, p), 'utf8').replace(/^\uFEFF/, '');
let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const base = Date.UTC(2026, 5, 1, 12, 0, 0);
const deviceId = 'a1b2c3d4e5f60708';
const deviceKey = await L.deviceKeyFromId(deviceId);
const otherDeviceKey = await L.deviceKeyFromId('ffffffffffffffff');

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pubB64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const { privateKey: wrongPrivate } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64u = value => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value), 'utf8').toString('base64url');
function tokenFor(claims, key = privateKey) {
  const segment = 'gl1.' + b64u(claims);
  const sig = cryptoSign('sha256', Buffer.from(segment, 'utf8'), key);
  return segment + '.' + sig.toString('base64url');
}
const fullClaims = overrides => ({
  v: 1, typ: 'goldyab-license', plan: 'full', lid: 'lic-1234', sub: deviceKey,
  iat: base, exp: base + 30 * DAY, graceMs: 3 * DAY, ...overrides,
});

/* ---------- ۱) توکن، امضا و اعتبارسنجی ---------- */
check('base64url roundtrip and rejects invalid chars',
  Buffer.from(L.base64UrlToBytes(L.bytesToBase64Url(new Uint8Array([0, 255, 1, 2])))).toString('hex') === '00ff0102' &&
  L.base64UrlToBytes('ab+c') === null && L.base64UrlToBytes('a') === null);
check('device id normalization and validation',
  L.normalizeDeviceId(' A1B2C3D4E5F60708 ') === deviceId && L.normalizeDeviceId('xyz') === null &&
  L.normalizeDeviceId('abc') === null && L.normalizeDeviceId('a'.repeat(65)) === null &&
  /^[0-9a-f]{64}$/.test(deviceKey));
check('device key is sha256 of normalized id', deviceKey === (await L.sha256Hex(deviceId)));

const parsed = L.parseLicenseToken(tokenFor(fullClaims()));
check('token format parses claims', !parsed.error && parsed.claims.lid === 'lic-1234' && parsed.claims.plan === 'full');
check('malformed tokens rejected by parser',
  L.parseLicenseToken('').error === 'format' && L.parseLicenseToken('gl1.abc').error === 'format' &&
  L.parseLicenseToken('v2.' + b64u(fullClaims()) + '.' + 'A'.repeat(344)).error === 'format' &&
  L.parseLicenseToken('gl1.' + b64u('not json') + '.' + 'A'.repeat(344)).error === 'payload' &&
  L.parseLicenseToken('gl1.' + b64u(fullClaims()) + '.AAAA').error === 'format');
const verified = await L.verifyLicenseToken(tokenFor(fullClaims()), pubB64);
check('valid RSA/SHA-256 token verifies', verified.ok && verified.claims.sub === deviceKey && verified.claims.graceMs === 3 * DAY);
const wrongPub = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
check('token signature checked against public key', (await L.verifyLicenseToken(tokenFor(fullClaims()), wrongPub)).ok === false);
const tamperedToken = 'gl1.' + b64u(fullClaims({ exp: base + 999 * DAY })) + '.' + tokenFor(fullClaims()).split('.')[2];
check('tampered payload fails verification', (await L.verifyLicenseToken(tamperedToken, pubB64)).reason === 'signature');
check('token signed by wrong private key rejected', (await L.verifyLicenseToken(tokenFor(fullClaims(), wrongPrivate), pubB64)).reason === 'signature');
check('embedded production public key decodes and verifies (rejects unknown signature)',
  typeof LICENSE_PUBLIC_KEY === 'string' && Buffer.from(LICENSE_PUBLIC_KEY, 'base64').length > 200 &&
  (await L.verifyLicenseToken(tokenFor(fullClaims()), LICENSE_PUBLIC_KEY)).ok === false);

check('claims validation rejects wrong shape',
  L.validateLicenseClaims(fullClaims(), deviceKey) === null &&
  L.validateLicenseClaims(fullClaims({ v: 2 }), deviceKey) === 'invalid-claims' &&
  L.validateLicenseClaims(fullClaims({ typ: 'other' }), deviceKey) === 'invalid-claims' &&
  L.validateLicenseClaims(fullClaims({ plan: 'gold' }), deviceKey) === 'invalid-claims' &&
  L.validateLicenseClaims(fullClaims({ lid: 'x' }), deviceKey) === 'invalid-claims' &&
  L.validateLicenseClaims(fullClaims({ iat: 1 }), deviceKey) === 'invalid-claims' &&
  L.validateLicenseClaims(fullClaims({ exp: 'soon' }), deviceKey) === 'invalid-claims' &&
  L.validateLicenseClaims(fullClaims({ graceMs: L.LICENSE_MAX_GRACE_MS + 1 }), deviceKey) === 'invalid-claims');
check('claims bound to device hash', L.validateLicenseClaims(fullClaims({ sub: otherDeviceKey }), deviceKey) === 'device-mismatch');

/* ---------- ۲) زمان سرور، مهلت آفلاین، انقضا، برگشت ساعت ---------- */
const clockAt = (claims, localNow) => L.createLicenseClock(claims, localNow);
const claims = fullClaims();
const clock = clockAt(claims, base);
const evAt = (localNow, c = clock, cl = claims) => L.evaluateLicense(cl, { deviceKey, clock: c, localNow });

const active = evAt(base + HOUR);
check('full license active online', !active.locked && active.state === 'active' && active.reason === '' &&
  active.plan === 'full' && active.remainingMs === 3 * DAY - HOUR && active.expiresAt === base + 30 * DAY);
check('offline grace boundary before deadline still active', !evAt(base + 3 * DAY - 1).locked);
const graceLocked = evAt(base + 3 * DAY);
check('offline grace ends at signed iat+graceMs', graceLocked.locked && graceLocked.reason === 'offline-grace' &&
  graceLocked.needsOnline === true && graceLocked.remainingMs === 0);
check('offline grace clock advances lastLocal monotonically', active.nextClock.lastLocal === base + HOUR &&
  graceLocked.nextClock.lastLocal === base + 3 * DAY);

const newClaims = fullClaims({ iat: base + 10 * DAY, exp: base + 30 * DAY });
const newClock = clockAt(newClaims, base + 10 * DAY);
check('online refresh renews offline grace without extending hard expiry',
  !evAt(base + 10 * DAY + 2 * DAY, newClock, newClaims).locked &&
  evAt(base + 13 * DAY, newClock, newClaims).reason === 'offline-grace' &&
  evAt(base + 30 * DAY, newClock, newClaims).reason === 'expired');
check('offline token copied to another device rejected', evAt(base + HOUR, clock, claims) &&
  L.evaluateLicense(claims, { deviceKey: otherDeviceKey, clock, localNow: base + HOUR }).reason === 'device-mismatch');

const shortExp = fullClaims({ exp: base + 1 * DAY, graceMs: 3 * DAY });
const shortClock = clockAt(shortExp, base);
check('hard expiry wins over longer offline grace', (() => {
  const ev = L.evaluateLicense(shortExp, { deviceKey, clock: shortClock, localNow: base + 1 * DAY });
  return ev.locked && ev.reason === 'expired' && ev.needsOnline === false;
})());
const trialClaims = fullClaims({ plan: 'trial', lid: 'trial-12345678', exp: base + 3 * DAY, graceMs: 3 * DAY });
const trialClock = clockAt(trialClaims, base);
check('trial active during 3 days and expires with trial-expired reason', (() => {
  const ok = L.evaluateLicense(trialClaims, { deviceKey, clock: trialClock, localNow: base + 2 * DAY });
  const exp = L.evaluateLicense(trialClaims, { deviceKey, clock: trialClock, localNow: base + 3 * DAY });
  return !ok.locked && ok.plan === 'trial' && exp.locked && exp.reason === 'trial-expired' && exp.needsOnline === false;
})());
const trialGraceClaims = fullClaims({ plan: 'trial', lid: 'trial-12345678', exp: base + 3 * DAY, graceMs: 1 * DAY });
const trialGraceClock = clockAt(trialGraceClaims, base);
check('trial offline grace can require reconnect before hard expiry', (() => {
  const ev = L.evaluateLicense(trialGraceClaims, { deviceKey, clock: trialGraceClock, localNow: base + 1 * DAY + 1 });
  return ev.locked && ev.reason === 'offline-grace' && ev.needsOnline === true;
})());

const rollbackClock = { v: 1, anchorServer: claims.iat, anchorLocal: base, lastLocal: base + 2 * DAY };
const rollback = L.evaluateLicense(claims, { deviceKey, clock: rollbackClock, localNow: base + 2 * DAY - 11 * 60 * 1000 });
check('clock rollback over 10 minutes locks and needs online', rollback.locked && rollback.reason === 'clock' && rollback.needsOnline === true);
check('small clock jitter under 10 minutes tolerated', !L.evaluateLicense(claims, { deviceKey, clock: rollbackClock, localNow: base + 2 * DAY - 5 * 60 * 1000 }).locked);
check('missing or mismatched clock requires online', L.evaluateLicense(claims, { deviceKey, clock: null, localNow: base }).reason === 'clock' &&
  L.evaluateLicense(claims, { deviceKey, clock: { ...clock, anchorServer: base - 1 }, localNow: base }).reason === 'clock');
check('forward local clock cannot extend license', (() => {
  const ev = L.evaluateLicense(claims, { deviceKey, clock, localNow: base + 40 * DAY });
  return ev.locked && ev.reason === 'expired';
})());
check('invalid clock record rejected by parser and factory',
  L.parseLicenseClock({ v: 1, anchorServer: base, anchorLocal: base, lastLocal: base - 1 }) === null &&
  L.parseLicenseClock({ v: 1, anchorServer: 'x', anchorLocal: base, lastLocal: base }) === null &&
  L.createLicenseClock(claims, 5) === null);

/* ---------- ۳) ذخیره‌سازی، ادغام و لغو ---------- */
const oldRec = { v: 1, token: tokenFor(fullClaims()), clock: { v: 1, anchorServer: base, anchorLocal: base, lastLocal: base + DAY } };
const latestClaims = fullClaims({ iat: base + 2 * DAY, exp: base + 32 * DAY });
const newRec = { v: 1, token: tokenFor(latestClaims), clock: { v: 1, anchorServer: base + 2 * DAY, anchorLocal: base + 2 * DAY, lastLocal: base + 2 * DAY + 5000 } };
const parsedRec = L.parseLicenseRecord(L.serializeLicenseRecord(newRec));
check('license record serialize/parse roundtrip', parsedRec && parsedRec.token === newRec.token && parsedRec.clock.lastLocal === newRec.clock.lastLocal);
check('malformed license record rejected', L.parseLicenseRecord('x') === null &&
  L.parseLicenseRecord(JSON.stringify({ v: 1, token: 'gl1.x', clock: { v: 1 } })) === null &&
  L.parseLicenseRecord(JSON.stringify({ v: 2 })) === null);
const merged = L.mergeLicenseRecords([oldRec, newRec, null]);
check('merge picks newest signed token and strictest lastLocal', merged && merged.token === newRec.token && merged.clock.lastLocal === newRec.clock.lastLocal);
const revokedOlder = { v: 1, revoked: true, at: base + DAY };
const revokedNewer = { v: 1, revoked: true, at: base + 5 * DAY };
check('revocation newer than token wins over stale token copy', (() => {
  const m = L.mergeLicenseRecords([newRec, revokedNewer]);
  return m && m.revoked === true && m.at === base + 5 * DAY;
})());
check('newer token activation after old revocation marker wins', (() => {
  const m = L.mergeLicenseRecords([revokedOlder, newRec]);
  return m && m.token === newRec.token && !m.revoked;
})());
check('revoked record parse/serialize', (() => {
  const r = L.createRevokedRecord(base + 100);
  const p = L.parseLicenseRecord(L.serializeLicenseRecord(r));
  return p && p.revoked === true && p.at === base + 100;
})());
check('merge empty returns null', L.mergeLicenseRecords([null, null]) === null);

/* ---------- ۴) خروجی داده شخصی پس از قفل ---------- */
const snapshot = {
  'goldyab.settings.v1': JSON.stringify({ geram18: 24846000, auto: true }),
  'goldyab.live.v1': 'not-json',
  'goldyab.alerts.v1': JSON.stringify({ gold: 25000000 }),
  'other.private': 'should-not-export',
};
const collected = L.collectPersonalData(snapshot);
check('personal data collects only goldyab keys and parses JSON safely',
  Object.keys(collected).join(',') === 'goldyab.alerts.v1,goldyab.live.v1,goldyab.settings.v1' &&
  collected['goldyab.settings.v1'].geram18 === 24846000 && collected['goldyab.live.v1'] === 'not-json' &&
  collected['other.private'] === undefined);
const exported = L.buildPersonalDataExport(snapshot, base);
check('personal data export has version/time/filtered payload',
  exported.app === 'goldyab' && exported.kind === 'personal-data-export' && exported.version === 1 &&
  exported.exportedAt === '2026-06-01T12:00:00.000Z' && JSON.stringify(exported.data) === JSON.stringify(collected));
check('personal data filename is stable dated JSON', L.personalDataFilename(base) === 'goldyab-data-2026-06-01.json');
check('empty/invalid snapshot handled', Object.keys(L.collectPersonalData(null)).length === 0);

/* ---------- ۵) قرارداد کلاینت، CSP، کش و native ---------- */
const trialJs = read('trial.js');
const configJs = read('config.js');
const sw = read('sw.js');
const trialHtml = read('trial.html');
check('config exposes license endpoint and public key only', LICENSE_URL === 'https://amin.ovh/goldyab/license.php' &&
  configJs.includes('LICENSE_URL') && configJs.includes('LICENSE_PUBLIC_KEY') && !/BEGIN PRIVATE KEY/.test(configJs));
check('trial.html CSP allows license host only in trial shell', (() => {
  const csp = (/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(trialHtml) || [])[1] || '';
  const indexCsp = (/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(read('index.html')) || [])[1] || '';
  return /connect-src 'self' https:\/\/amin\.ovh /.test(csp) && !indexCsp.includes('amin.ovh') && !/unsafe-inline|unsafe-eval/.test(csp);
})());
check('trial.js verifies signed token and binds claims to device before storing',
  trialJs.includes('verifyLicenseToken(data.license, LICENSE_PUBLIC_KEY)') &&
  trialJs.includes('validateLicenseClaims(verified.claims, deviceKey)') &&
  trialJs.includes('storeServerLicense') && trialJs.includes('createLicenseClock'));
check('trial.js never accepts unsigned server license', trialJs.includes("typeof data.license !== 'string'") &&
  trialJs.includes('bad_signature') && !trialJs.includes('atob(data.license'));
check('trial.js handles status/activate/transfer actions and errors',
  ['status', 'activate', 'transfer'].every(a => trialJs.includes("'" + a + "'")) &&
  ['device_mismatch', 'invalid_transfer', 'revoked', 'rate_limited', 'offline-grace', 'trial-expired'].every(e => trialJs.includes(e)));
check('trial.js stores license/device in three places and keeps legacy migration', trialJs.includes('persistLicense') &&
  trialJs.includes('localStorage.setItem(LICENSE_RECORD_KEY') && trialJs.includes('writeCookie(LICENSE_COOKIE') &&
  trialJs.includes("writeIdbKey('license'") && trialJs.includes('loadLegacyRecord') && trialJs.includes('unlockLegacy'));
check('lock screen always offers personal data view/export without app.js', (() => {
  const render = trialJs.slice(trialJs.indexOf('function renderLock'), trialJs.indexOf('function lockScreen'));
  return render.includes('buildActivationForm(card') && render.includes('buildDataSection(card)') &&
    trialJs.includes('buildPersonalDataExport') && trialJs.includes('downloadPersonalData') &&
    trialJs.includes('personalDataFilename') && trialJs.includes('navigator.clipboard');
})());
check('offline/expiry/revocation/transfer lock reasons have UI text', ['trial-expired', 'expired', 'offline-grace', 'clock', 'revoked', 'device-mismatch', 'offline', 'invalid-license']
  .every(r => trialJs.includes("case '" + r + "'")));
check('native sync sends locked/expires and native activity honors lock', trialJs.includes("androidAppUrl('trial', 'expires'") &&
  trialJs.includes('locked: ev.locked') && read('twa/native/TrialSyncActivity.java').includes('LOCKED') &&
  read('twa/native/TrialSyncActivity.java').includes('getQueryParameter("locked")') &&
  read('twa/native/TrialSyncActivity.java').includes('getBoolean(LOCKED, false)'));
check('trial.js version/css/cache and license-core included', trialHtml.includes('trial.js?v=10') &&
  trialHtml.includes('trial.css?v=2') && sw.includes("const CACHE = 'goldyab-v59'") &&
  /const TRIAL = \[[^\]]*'\.\/trial\.js\?v=10'/.test(sw) && /const TRIAL = \[[^\]]*'\.\/license-core\.js'/.test(sw));

/* ---------- ۶) قرارداد سرور و CLI و اسرار ---------- */
for (const file of ['license-core.js', 'server/license-lib.php', 'server/license.php', 'server/license-admin.php',
  'server/license-pure-test.php', 'server/license-README.md', 'docs/specs/phase-05.md']) {
  check('file exists: ' + file, existsSync(resolve(ROOT, file)));
}
const lib = read('server/license-lib.php');
const licensePhp = read('server/license.php');
const adminPhp = read('server/license-admin.php');
const pureTest = read('server/license-pure-test.php');
check('server signs tokens with RSA/SHA-256 and gl1 prefix', lib.includes('openssl_sign(') &&
  lib.includes('OPENSSL_ALGO_SHA256') && lib.includes("GOLDYAB_LICENSE_TOKEN_PREFIX = 'gl1'") &&
  lib.includes("GOLDYAB_LICENSE_TOKEN_PREFIX . '.'") && lib.includes("'typ' => GOLDYAB_LICENSE_TYP") &&
  lib.includes("'graceMs' =>") && lib.includes('hash(\'sha256\', $did)'));
check('private signing key stays outside repo/config', lib.includes('private_key_file') &&
  lib.includes('goldyab-license-private.pem') && lib.includes('goldyab-license-config.php') &&
  lib.includes('GOLDYAB_LICENSE_CONFIG') && !lib.includes('BEGIN PRIVATE KEY') && !lib.includes('BEGIN RSA PRIVATE KEY'));
check('license.php method/body/rate/security/CORS hardening', licensePhp.includes("if ($method !== 'POST')") &&
  licensePhp.includes('$length > 4096') && licensePhp.includes('license_rate') &&
  licensePhp.includes('REMOTE_ADDR') && !licensePhp.includes('HTTP_X_FORWARDED_FOR') &&
  licensePhp.includes("header('X-Content-Type-Options: nosniff')") && licensePhp.includes("header('X-Frame-Options: DENY')") &&
  licensePhp.includes("header('Retry-After: '") && licensePhp.includes('http_response_code(429)') &&
  !licensePhp.includes('Access-Control-Allow-Origin: *') &&
  licensePhp.includes("$config['allowed_origin']"));
check('license.php supports status/activate/transfer and revocation/device checks',
  ["'status'", "'activate'", "'transfer'"].every(a => licensePhp.includes(a)) &&
  licensePhp.includes("'device_mismatch'") && licensePhp.includes("'invalid_transfer'") &&
  licensePhp.includes("'revoked'") && licensePhp.includes('hash_equals(') &&
  licensePhp.includes('transfer_expires_at') && licensePhp.includes('license_private_key($config)'));
check('license db has trial/licenses/events/rate/displaced tables and hashed codes',
  lib.includes('CREATE TABLE IF NOT EXISTS licenses') && lib.includes('CREATE TABLE IF NOT EXISTS license_events') &&
  lib.includes('CREATE TABLE IF NOT EXISTS license_rate') && lib.includes('CREATE TABLE IF NOT EXISTS trial') &&
  lib.includes('CREATE TABLE IF NOT EXISTS license_displaced') &&
  lib.includes('code_hash TEXT NOT NULL UNIQUE') && lib.includes('device_key TEXT') &&
  lib.includes('revoked_at INTEGER') && !lib.includes('code TEXT'));
check('server blocks fresh trial for displaced devices after transfer', licensePhp.includes('license_displaced') &&
  licensePhp.includes("INSERT OR REPLACE INTO license_displaced") &&
  licensePhp.includes("goldyab_license_respond(409, ['error' => 'device_mismatch'])") &&
  trialJs.includes("res.error === 'device_mismatch' || res.error === 'device-mismatch'") &&
  trialJs.includes("await persistLicense(null)"));
check('admin CLI only runs from CLI and supports lifecycle commands',
  adminPhp.includes("PHP_SAPI !== 'cli'") && ['create', 'list', 'show', 'renew', 'revoke', 'transfer']
    .every(c => adminPhp.includes("$command === '" + c + "'")) &&
  adminPhp.includes('goldyab_license_generate_code') && adminPhp.includes('goldyab_license_log_event') &&
  adminPhp.includes('transfer_token'));
check('PHP pure tests cover code normalization/token signing/tamper rejection',
  pureTest.includes('goldyab_license_sign_token') && pureTest.includes('openssl_verify') &&
  pureTest.includes('tampered payload fails signature check') && pureTest.includes('generated activation code'));
const testWf = read('.github/workflows/test.yml');
check('CI lints ALL server PHP, runs license tests and phase5 tests', testWf.includes("find server -name '*.php'") &&
  testWf.includes('php server/license-pure-test.php') && testWf.includes('node phase5.test.mjs'));
const gitignore = read('.gitignore');
check('.gitignore protects license config/private keys/db', gitignore.includes('**/goldyab-api-config.php') &&
  gitignore.includes('*.pem') && gitignore.includes('*.key') && gitignore.includes('*.sqlite'));
const repoText = ['config.js', 'trial.js', 'license-core.js', 'server/license.php', 'server/license-lib.php',
  'server/license-admin.php', 'server/license-pure-test.php', 'docs/specs/phase-05.md'].map(read).join('\n');
const privateKeyMarker = new RegExp('-----BEGIN ' + '(?:RSA |EC |OPENSSH )?' + 'PRIVATE KEY-----');
check('no private signing key material in phase5 source/docs', !privateKeyMarker.test(repoText));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
