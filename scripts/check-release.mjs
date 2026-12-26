#!/usr/bin/env node
/* بررسی هماهنگی نسخه/build/packageId/host بین config.js و مانیفست‌های TWA پیش از بیلد انتشار */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXPECTED_PACKAGE = 'com.kevinmehr.goldyab';
export const EXPECTED_HOST = 'kevinmehr1980-glitch.github.io';

export function validateReleaseConfig({ configSource, fullManifest, trialManifest }) {
  const errors = [];
  const versionMatch = /APP_VERSION\s*=\s*'([^']+)'/.exec(String(configSource));
  const buildMatch = /APP_BUILD\s*=\s*(\d+)/.exec(String(configSource));
  const version = versionMatch ? versionMatch[1] : null;
  const build = buildMatch ? Number(buildMatch[1]) : null;
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) errors.push('config APP_VERSION invalid');
  if (!Number.isSafeInteger(build) || build <= 0) errors.push('config APP_BUILD invalid');
  if (!version || !build) return { ok: false, errors, version, build, expectedBadging: '' };

  const checkManifest = (label, manifest, trial) => {
    if (!manifest || typeof manifest !== 'object') { errors.push(label + ' manifest invalid'); return; }
    if (manifest.packageId !== EXPECTED_PACKAGE) errors.push(label + ' packageId mismatch');
    if (manifest.host !== EXPECTED_HOST) errors.push(label + ' host mismatch');
    if ((manifest.appVersion ?? manifest.appVersionName) !== version) errors.push(label + ' appVersion mismatch');
    if (Number(manifest.appVersionCode) !== build) errors.push(label + ' appVersionCode mismatch');
    const startUrl = String(manifest.startUrl || '');
    if (!startUrl.startsWith('/gold-app/')) errors.push(label + ' startUrl path invalid');
    if (!startUrl.includes('native_build=' + build)) errors.push(label + ' startUrl native_build mismatch');
    if (!startUrl.includes('native_version=' + version)) errors.push(label + ' startUrl native_version mismatch');
    if (trial) {
      if (!startUrl.startsWith('/gold-app/trial.html')) errors.push(label + ' must start at trial.html');
      if (!startUrl.includes('trial=1')) errors.push(label + ' must include trial=1');
      if (manifest.webManifestUrl !== `https://${EXPECTED_HOST}/gold-app/trial-manifest.json`) errors.push(label + ' trial manifest URL invalid');
    } else {
      if (startUrl.includes('trial.html')) errors.push(label + ' must not start trial');
      if (manifest.webManifestUrl !== `https://${EXPECTED_HOST}/gold-app/manifest.json`) errors.push(label + ' manifest URL invalid');
    }
    if (manifest.signingKey?.path !== './android.keystore' || manifest.signingKey?.alias !== 'goldyab') {
      errors.push(label + ' signingKey mismatch');
    }
    for (const key of ['iconUrl', 'maskableIconUrl']) {
      const value = String(manifest[key] || '');
      if (!value.startsWith(`https://${EXPECTED_HOST}/gold-app/`)) errors.push(label + ' ' + key + ' invalid');
    }
  };
  checkManifest('full', fullManifest, false);
  checkManifest('trial', trialManifest, true);
  return {
    ok: errors.length === 0,
    errors,
    version,
    build,
    expectedBadging: `package: name='${EXPECTED_PACKAGE}' versionCode='${build}' versionName='${version}'`,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const read = p => readFileSync(resolve(root, p), 'utf8').replace(/^\uFEFF/, '');
  const result = validateReleaseConfig({
    configSource: read('config.js'),
    fullManifest: JSON.parse(read('twa/twa-manifest.json')),
    trialManifest: JSON.parse(read('twa/twa-manifest-trial.json')),
  });
  if (process.argv.includes('--expected-badging')) {
    if (!result.ok) { console.error(result.errors.join('; ')); process.exit(1); }
    process.stdout.write(result.expectedBadging);
    process.exit(0);
  }
  if (!result.ok) {
    console.error('release config check failed:\n- ' + result.errors.join('\n- '));
    process.exit(1);
  }
  console.log(`release config ok: ${EXPECTED_PACKAGE} ${result.version} (${result.build})`);
}
