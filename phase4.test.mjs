/* تست‌های دفاعی فاز ۴: اعتبارسنجی به‌روزرسانی، CSP، API، مجوزها، انتشار و اسرار — اجرا با Node */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normalizeSha256, isAllowedUpdateUrl, isAllowedRedirectUrl, isAllowedAssetName, verifyReleaseUpdate,
} from './update-core.js';
import { validateReleaseConfig } from './scripts/check-release.mjs';
import { androidAppUrl } from './native.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(resolve(ROOT, p), 'utf8').replace(/^\uFEFF/, '');
let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}

const SHA = 'a'.repeat(64);
const validRelease = () => ({
  tag_name: 'apk-v19',
  draft: false,
  prerelease: false,
  assets: [
    { name: 'goldyab-trial-v19.apk', browser_download_url: 'https://github.com/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-trial-v19.apk', digest: 'sha256:' + SHA },
    { name: 'goldyab-v19.apk', browser_download_url: 'https://github.com/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v19.apk', digest: 'sha256:' + 'B'.repeat(64) },
  ],
});

// ---------- update-core: digest / URL / release ----------
check('sha256 accepts prefixed hex and normalizes', normalizeSha256('sha256:' + 'AB'.repeat(32)) === 'ab'.repeat(32));
check('sha256 accepts bare hex', normalizeSha256(SHA) === SHA);
check('sha256 rejects empty/short/non-hex/type', normalizeSha256('') === null && normalizeSha256('a'.repeat(63)) === null &&
  normalizeSha256('g'.repeat(64)) === null && normalizeSha256(null) === null && normalizeSha256(123) === null);
check('update URL allows official release/mirror/raw', isAllowedUpdateUrl('https://github.com/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v19.apk') &&
  isAllowedUpdateUrl('https://kevinmehr1980-glitch.github.io/gold-app/apk/goldyab-v19.apk') &&
  isAllowedUpdateUrl('https://raw.githubusercontent.com/kevinmehr1980-glitch/gold-app/main/apk/goldyab-v19.apk'));
check('update URL rejects http and wrong hosts', !isAllowedUpdateUrl('http://github.com/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v19.apk') &&
  !isAllowedUpdateUrl('https://evil.example/goldyab-v19.apk') &&
  !isAllowedUpdateUrl('https://github.com.evil.example/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v19.apk') &&
  !isAllowedUpdateUrl('https://raw.githubusercontent.com/other/repo/main/apk/goldyab-v19.apk'));
check('update URL rejects userinfo, bad port, hash, traversal', !isAllowedUpdateUrl('https://user:pass@github.com/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v19.apk') &&
  !isAllowedUpdateUrl('https://github.com:8443/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v19.apk') &&
  !isAllowedUpdateUrl('https://github.com/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v19.apk#x') &&
  !isAllowedUpdateUrl('https://kevinmehr1980-glitch.github.io/gold-app/apk/%2e%2e/secret.apk') &&
  !isAllowedUpdateUrl('https://kevinmehr1980-glitch.github.io/gold-app/apk/not-an-apk.zip'));
check('redirect URL allows GitHub release asset hosts only', isAllowedRedirectUrl('https://objects.githubusercontent.com/github-production-release-asset/x') &&
  isAllowedRedirectUrl('https://release-assets.githubusercontent.com/x') &&
  isAllowedRedirectUrl('https://github.com/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v19.apk'));
check('redirect URL rejects other hosts/http/userinfo', !isAllowedRedirectUrl('https://evil.example/goldyab.apk') &&
  !isAllowedRedirectUrl('http://objects.githubusercontent.com/x') &&
  !isAllowedRedirectUrl('https://user@objects.githubusercontent.com/x') &&
  !isAllowedRedirectUrl('https://github.com/other/repo/releases/download/x.apk'));
check('asset name must exact full APK name', isAllowedAssetName('goldyab-v19.apk', 19) && !isAllowedAssetName('goldyab-trial-v19.apk', 19) &&
  !isAllowedAssetName('goldyab-v18.apk', 19) && !isAllowedAssetName('goldyab-v0.apk', 0));

const good = verifyReleaseUpdate(validRelease(), 18);
check('valid release selects exact full APK with normalized digest', good.reason === null && good.update && good.update.build === 19 &&
  good.update.name === 'goldyab-v19.apk' && good.update.sha256 === 'b'.repeat(64) && good.update.url.includes('/goldyab-v19.apk'));
check('trial APK is never selected', verifyReleaseUpdate(validRelease(), 18).update.name !== 'goldyab-trial-v19.apk');
check('same/older build is up-to-date', verifyReleaseUpdate(validRelease(), 19).reason === 'up-to-date' &&
  verifyReleaseUpdate(validRelease(), 20).reason === 'up-to-date');
check('draft/prerelease release rejected', verifyReleaseUpdate({ ...validRelease(), prerelease: true }, 18).reason === 'not-stable' &&
  verifyReleaseUpdate({ ...validRelease(), draft: true }, 18).reason === 'not-stable');
check('bad tag/release rejected', verifyReleaseUpdate({ ...validRelease(), tag_name: 'v19' }, 18).reason === 'invalid-tag' &&
  verifyReleaseUpdate({ ...validRelease(), tag_name: 'apk-v0' }, 18).reason === 'invalid-tag' &&
  verifyReleaseUpdate(null, 18).reason === 'invalid-release' && verifyReleaseUpdate([], 18).reason === 'invalid-release');
check('missing/wrong/duplicate asset rejected', (() => {
  const r = validRelease(); r.assets = [{ name: 'goldyab-v18.apk', browser_download_url: 'https://github.com/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v18.apk', digest: 'sha256:' + SHA }];
  const missing = verifyReleaseUpdate(r, 18).reason;
  const d = validRelease(); d.assets.push({ ...d.assets[1] });
  return missing === 'asset-missing' && verifyReleaseUpdate(d, 18).reason === 'duplicate-asset';
})());
check('missing/invalid digest rejected', (() => {
  const r = validRelease(); delete r.assets[1].digest;
  const r2 = validRelease(); r2.assets[1].digest = 'md5:abc';
  const r3 = validRelease(); r3.assets[1].digest = 'sha256:' + 'z'.repeat(64);
  return verifyReleaseUpdate(r, 18).reason === 'digest-missing' && verifyReleaseUpdate(r2, 18).reason === 'digest-invalid' &&
    verifyReleaseUpdate(r3, 18).reason === 'digest-invalid';
})());
check('unsafe asset URL rejected even with digest', (() => {
  const r = validRelease(); r.assets[1].browser_download_url = 'https://evil.example/goldyab-v19.apk';
  return verifyReleaseUpdate(r, 18).reason === 'url-not-allowed';
})());

// ---------- update.js / sw / native.js ----------
const updateJs = read('update.js');
check('web updater uses verified release and never raw asset URL', updateJs.includes('verifyReleaseUpdate(rel, INSTALLED_BUILD)') &&
  updateJs.includes('update.sha256') && !updateJs.includes('asset.browser_download_url') && !updateJs.includes("find(a => /^goldyab-v"));
check('web updater refuses incomplete security metadata', ['asset-missing', 'duplicate-asset', 'digest-missing', 'digest-invalid', 'url-not-allowed']
  .every(reason => updateJs.includes("'" + reason + "'")));
check('native update URL encodes sha and fallback', (() => {
  const url = androidAppUrl('update', 'url', 'https://github.com/kevinmehr1980-glitch/gold-app/releases/download/apk-v19/goldyab-v19.apk',
    'https://kevinmehr1980-glitch.github.io/gold-app/apk/goldyab-v19.apk', { sha: SHA, raw: 'https://raw.githubusercontent.com/x/y.apk' });
  return url.startsWith('intent://update?url=') && url.includes('scheme=goldyab;package=com.kevinmehr.goldyab;') &&
    url.includes('sha=' + SHA) && url.includes('S.browser_fallback_url=') && !url.includes('browser_fallback_url=https://');
})());

const sw = read('sw.js');
check('sw cache bumped and includes update-core module', sw.includes("const CACHE = 'goldyab-v58'") &&
  /const MODULES = \[[^\]]*'\.\/update-core\.js'/.test(sw));
check('sw only caches same-origin GET and basic responses', sw.includes("e.request.method !== 'GET' || url.origin !== self.location.origin") &&
  sw.includes("res.ok && res.type === 'basic'") && sw.includes("url.pathname.endsWith('/config.js')"));

// ---------- CSP ----------
const index = read('index.html');
const trialHtml = read('trial.html');
const cspOf = html => (/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html) || [])[1] || '';
const csp = cspOf(index);
const trialCsp = cspOf(trialHtml);
check('index CSP enforces self scripts and forbids unsafe/object/base/form/frame', csp.includes("default-src 'self'") &&
  csp.includes("script-src 'self'") && csp.includes("object-src 'none'") && csp.includes("base-uri 'none'") &&
  csp.includes("form-action 'none'") && csp.includes("frame-src 'none'") && !/unsafe-inline|unsafe-eval/.test(csp) && !csp.includes('*'));
check('index CSP connect-src is explicit host allowlist', (() => {
  const m = /connect-src ([^;]+)/.exec(csp);
  if (!m) return false;
  const hosts = m[1].split(/\s+/).filter(h => h.startsWith('https://'));
  return m[1].includes("'self'") && hosts.length === 4 && hosts.includes('https://raw.githubusercontent.com') &&
    hosts.includes('https://api.priceto.day') && hosts.includes('https://apiv2.nobitex.ir') && hosts.includes('https://api.github.com');
})());
check('index forbids inline scripts/handlers and sets no-referrer', !/<script(?![^>]*\bsrc=)/i.test(index) &&
  !/\son[a-z]+\s*=/i.test(index) && index.includes('<meta name="referrer" content="no-referrer">'));
check('trial CSP only adds amin.ovh connect host and matches generator', trialCsp === csp.replace(
  "connect-src 'self' https://raw.githubusercontent.com",
  "connect-src 'self' https://amin.ovh https://raw.githubusercontent.com") && !/unsafe-inline|unsafe-eval/.test(trialCsp));

// ---------- native updater hardening ----------
const updateJava = read('twa/native/UpdateActivity.java');
const installPy = read('twa/install_native_updater.py');
check('native updater requires strong sha256 before download', updateJava.includes('private static boolean isStrongSha256') &&
  updateJava.includes('matches("^[0-9a-f]{64}$")') &&
  updateJava.indexOf('!isStrongSha256(expectedSha)') > updateJava.indexOf('private void startDownload') &&
  updateJava.indexOf('!isStrongSha256(expectedSha)') < updateJava.indexOf('new Thread(() -> downloadAll(candidates)).start()'));
check('native updater verifies digest unconditionally after download', updateJava.includes('if (!isStrongSha256(expectedSha) || !expectedSha.equals(actual))') &&
  !updateJava.includes('if (!expectedSha.isEmpty())'));
check('native updater rejects unsafe URLs and redirects', updateJava.includes('uri.getUserInfo() != null') &&
  updateJava.includes('port != -1 && port != 443') && updateJava.includes('path.contains("..")') &&
  updateJava.includes('isAllowedRedirect(next.toString())') && updateJava.includes('objects.githubusercontent.com') &&
  updateJava.includes('release-assets.githubusercontent.com'));
check('native updater verifies package name and higher version before install', updateJava.includes('verifyDownloadedApk()') &&
  updateJava.includes('getPackageArchiveInfo') && updateJava.includes('archive.packageName') &&
  updateJava.includes('getPackageName().equals(archive.packageName)') && updateJava.includes('archiveCode <= installedCode'));
check('native manifest hides install bridge and forbids cleartext', /android:name="\.UpdateInstallActivity"[\s\S]{0,120}android:exported="false"/.test(installPy) &&
  installPy.includes('android:usesCleartextTraffic="false"') && !installPy.includes('UpdateInstallActivity"\n        android:excludeFromRecents="true"\n        android:exported="true"'));
check('sync activities keep input bounds', read('twa/native/AlertSyncActivity.java').includes('encoded.length() > 4096') &&
  read('twa/native/TrialSyncActivity.java').includes('value >= MIN_VALID && value <= MAX_VALID'));

// ---------- API / trial hardening ----------
const schema = read('server/api/schema.sql');
const bootstrap = read('server/api/lib/bootstrap.php');
const ratesPhp = read('server/api/v1/rates.php');
const historyPhp = read('server/api/v1/history.php');
const healthPhp = read('server/api/v1/health.php');
const trialPhp = read('server/trial.php');
check('schema has api_rate_limits table with composite key', schema.includes('CREATE TABLE IF NOT EXISTS api_rate_limits') &&
  schema.includes('PRIMARY KEY (bucket_key, window_start)') && schema.includes('KEY idx_rate_window (window_start)'));
check('API rate limit uses REMOTE_ADDR and atomic upsert', bootstrap.includes('function goldyab_rate_limit') &&
  bootstrap.includes("$_SERVER['REMOTE_ADDR']") && !bootstrap.includes('HTTP_X_FORWARDED_FOR') &&
  bootstrap.includes('ON DUPLICATE KEY UPDATE hits = hits + 1') && bootstrap.includes("429, 'rate_limited'") &&
  bootstrap.includes("header('Retry-After: '"));
check('API rate limit pure boundary and fail-open logging', bootstrap.includes('function goldyab_rate_retry_after') &&
  bootstrap.includes('error_log(\'goldyab rate limit error: \'') && bootstrap.includes('return;'));
check('API responses carry security headers without wildcard CORS', bootstrap.includes('function goldyab_security_headers') &&
  bootstrap.includes("header('X-Frame-Options: DENY')") && bootstrap.includes("header('Referrer-Policy: no-referrer')") &&
  bootstrap.includes("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'") &&
  bootstrap.includes("header('Permissions-Policy: geolocation=(), microphone=(), camera=()')") &&
  !bootstrap.includes("Access-Control-Allow-Origin: *") && bootstrap.includes('in_array($origin, goldyab_allowed_origins(), true)'));
check('public API endpoints apply rate limits', ratesPhp.includes("goldyab_rate_limit('rates')") &&
  historyPhp.includes("goldyab_rate_limit('history', 60)") && healthPhp.includes("goldyab_rate_limit('health', 240)"));
const pureTests = read('server/api/tests/pure-test.php');
check('PHP pure tests cover rate limit fake data', pureTests.includes('goldyab_rate_retry_after(120, 120') &&
  pureTests.includes('goldyab_rate_retry_after(121, 120') && pureTests.includes('goldyab_rate_retry_after(2, 1'));
check('trial.php requires POST, bounds body and rate limits SQLite', trialPhp.includes("if ($method !== 'POST')") &&
  trialPhp.includes("header('Allow: POST')") && trialPhp.includes('$length > 4096') && trialPhp.includes('trial_rate') &&
  trialPhp.includes("$_SERVER['REMOTE_ADDR']") && trialPhp.includes("http_response_code(429)") &&
  trialPhp.includes("header('X-Content-Type-Options: nosniff')") && !trialPhp.includes('Access-Control-Allow-Origin: *'));

// ---------- release config / workflows ----------
const result = validateReleaseConfig({
  configSource: read('config.js'),
  fullManifest: JSON.parse(read('twa/twa-manifest.json')),
  trialManifest: JSON.parse(read('twa/twa-manifest-trial.json')),
});
check('current release config is consistent', result.ok && result.expectedBadging === "package: name='com.kevinmehr.goldyab' versionCode='18' versionName='1.0.18'", result.errors.join('; '));
check('release check rejects version/package/host/startUrl/signing mismatch', (() => {
  const base = { configSource: read('config.js'), fullManifest: JSON.parse(read('twa/twa-manifest.json')), trialManifest: JSON.parse(read('twa/twa-manifest-trial.json')) };
  const badVersion = validateReleaseConfig({ ...base, configSource: "export const APP_VERSION = '1.0.19'; export const APP_BUILD = 19;" });
  const badPackage = validateReleaseConfig({ ...base, fullManifest: { ...base.fullManifest, packageId: 'com.evil.app' } });
  const badHost = validateReleaseConfig({ ...base, fullManifest: { ...base.fullManifest, host: 'evil.example' } });
  const badTrial = validateReleaseConfig({ ...base, trialManifest: { ...base.trialManifest, startUrl: '/gold-app/index.html?app=android&native_build=18&native_version=1.0.18' } });
  const badKey = validateReleaseConfig({ ...base, fullManifest: { ...base.fullManifest, signingKey: { path: './other.keystore', alias: 'goldyab' } } });
  const badBadging = validateReleaseConfig({ ...base, configSource: "export const APP_VERSION = 'bad'; export const APP_BUILD = 0;" });
  return !badVersion.ok && !badPackage.ok && !badHost.ok && !badTrial.ok && !badKey.ok && !badBadging.ok && badBadging.expectedBadging === '';
})());
for (const file of ['.github/workflows/build-apk.yml', '.github/workflows/build-trial-apk.yml']) {
  const wf = read(file);
  check(file + ' has minimal permissions and refuses unsigned builds', wf.includes('permissions:\n  contents: read') &&
    wf.includes('ANDROID_KEYSTORE_B64 and ANDROID_KEYSTORE_PASSWORD secrets are required') &&
    wf.includes('ANDROID_EXPECTED_CERT_SHA256 secret is required'));
  check(file + ' removes bootstrap key generation/artifact', !wf.includes('BOOTSTRAP_KEY') && !wf.includes('keytool -genkeypair') &&
    !wf.includes('keystore-password.txt') && !wf.includes('bootstrap-signing-key'));
  check(file + ' checks released config and verifies APK signature/package/hash', wf.includes('node scripts/check-release.mjs') &&
    wf.includes('apksigner') && wf.includes('verify --verbose --print-certs') && wf.includes('aapt') &&
    wf.includes('--expected-badging') && wf.includes('sha256sum') && wf.includes('*.apk.sha256'));
}
const testWf = read('.github/workflows/test.yml');
check('CI runs phase4 tests and release config check', testWf.includes('phase4.test.mjs') && testWf.includes('check-release.mjs'));

// ---------- secrets / permissions ----------
const gitignore = read('.gitignore');
check('.gitignore covers keys, env, local config and databases', ['*.keystore', '*.jks', '*.p12', '.env', '.env.*',
  '**/goldyab-api-config.php', 'server/api/config.php', '*.sqlite', '*.db', '*.log'].every(p => gitignore.includes(p)));
check('sensitive local files are absent from repository', !existsSync(resolve(ROOT, 'goldyab-api-config.php')) &&
  !existsSync(resolve(ROOT, 'server/api/config.php')) && !existsSync(resolve(ROOT, 'server/api/config.local.php')) &&
  !existsSync(resolve(ROOT, 'twa/android.keystore')) && !existsSync(resolve(ROOT, '.env')));
const skipped = new Set(['.git', 'node_modules', '__pycache__']);
const binaryExt = new Set(['.apk', '.png', '.webp', '.jpg', '.jpeg', '.woff', '.woff2', '.ttf', '.pyc', '.zip', '.ico']);
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (skipped.has(name)) continue;
    const full = resolve(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (!binaryExt.has(extname(name).toLowerCase()) && st.size < 512 * 1024) out.push(full);
  }
  return out;
}
const secretPatterns = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bghp_[A-Za-z0-9]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgl_[0-9a-f]{20,}\b/,
];
const secretHits = [];
for (const file of walk(ROOT)) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { continue; }
  if (secretPatterns.some(re => re.test(text))) secretHits.push(file.slice(ROOT.length + 1));
}
check('repository text files contain no obvious real secrets/private keys', secretHits.length === 0, secretHits.join(', '));
const exampleConfig = read('server/api/config.example.php');
check('config example only contains placeholders', exampleConfig.includes("'pass' => 'DB_PASSWORD_HERE'") &&
  exampleConfig.includes("'ingest_token' => 'A_LONG_RANDOM_TOKEN_FOR_HTTP_INGEST'") &&
  !/'pass'\s*=>\s*'(?!DB_PASSWORD_HERE)/.test(exampleConfig));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
