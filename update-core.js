/* اعتبارسنجی خالص به‌روزرسانی APK: اثر انگشت، URLهای مجاز و انتخاب دارایی رسمی */
export const UPDATE_URL_RULES = [
  { host: 'github.com', prefix: '/kevinmehr1980-glitch/gold-app/releases/download/' },
  { host: 'kevinmehr1980-glitch.github.io', prefix: '/gold-app/apk/' },
  { host: 'raw.githubusercontent.com', prefix: '/kevinmehr1980-glitch/gold-app/main/apk/' },
];

export const REDIRECT_HOSTS = [
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'raw.githubusercontent.com',
  'kevinmehr1980-glitch.github.io',
];

export function normalizeSha256(value) {
  if (typeof value !== 'string') return null;
  let text = value.trim();
  if (/^sha256:/i.test(text)) text = text.slice(7);
  text = text.toLowerCase();
  return /^[0-9a-f]{64}$/.test(text) ? text : null;
}

function parseHttpsUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  let url;
  try { url = new URL(value); } catch (e) { return null; }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== '443') return null;
  if (url.hash) return null;
  let decoded;
  try { decoded = decodeURIComponent(url.pathname); } catch (e) { return null; }
  if (decoded.includes('..') || decoded.includes('\\') || decoded.includes('\0')) return null;
  return url;
}

export function isAllowedUpdateUrl(value) {
  const url = parseHttpsUrl(value);
  if (!url) return false;
  const path = url.pathname;
  if (!path.endsWith('.apk')) return false;
  return UPDATE_URL_RULES.some(rule => url.hostname === rule.host && path.startsWith(rule.prefix));
}

export function isAllowedRedirectUrl(value) {
  const url = parseHttpsUrl(value);
  if (!url) return false;
  if (!REDIRECT_HOSTS.includes(url.hostname)) return false;
  if (url.hostname === 'github.com') return url.pathname.startsWith(UPDATE_URL_RULES[0].prefix);
  if (url.hostname === 'raw.githubusercontent.com') return url.pathname.startsWith(UPDATE_URL_RULES[2].prefix);
  if (url.hostname === 'kevinmehr1980-glitch.github.io') return url.pathname.startsWith(UPDATE_URL_RULES[1].prefix);
  return true;
}

export function isAllowedAssetName(name, build) {
  return Number.isSafeInteger(build) && build > 0 && name === `goldyab-v${build}.apk`;
}

/**
 * اعتبارسنجی پاسخ GitHub Releases.
 * خروجی: { update: { build, name, url, sha256 } | null, reason: string | null }
 * هر دارایی بدون digest معتبر یا URL غیرمجاز رد می‌شود؛ APK تریال هرگز انتخاب نمی‌شود.
 */
export function verifyReleaseUpdate(release, installedBuild) {
  const installed = Number.isSafeInteger(installedBuild) && installedBuild > 0 ? installedBuild : 0;
  if (!release || typeof release !== 'object' || Array.isArray(release)) {
    return { update: null, reason: 'invalid-release' };
  }
  if (release.draft === true || release.prerelease === true) {
    return { update: null, reason: 'not-stable' };
  }
  const tag = typeof release.tag_name === 'string' ? release.tag_name : '';
  const match = /^apk-v([1-9]\d*)$/.exec(tag);
  if (!match) return { update: null, reason: 'invalid-tag' };
  const build = Number(match[1]);
  if (!Number.isSafeInteger(build) || build <= 0 || build > 100000000) {
    return { update: null, reason: 'invalid-tag' };
  }
  if (build <= installed) return { update: null, reason: 'up-to-date' };
  const expectedName = `goldyab-v${build}.apk`;
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const matches = assets.filter(asset => asset && typeof asset === 'object' && asset.name === expectedName);
  if (matches.length === 0) return { update: null, reason: 'asset-missing' };
  if (matches.length !== 1) return { update: null, reason: 'duplicate-asset' };
  const asset = matches[0];
  const url = typeof asset.browser_download_url === 'string' ? asset.browser_download_url : '';
  if (!isAllowedUpdateUrl(url)) return { update: null, reason: 'url-not-allowed' };
  if (asset.digest == null || asset.digest === '') return { update: null, reason: 'digest-missing' };
  const sha256 = normalizeSha256(asset.digest);
  if (!sha256) return { update: null, reason: 'digest-invalid' };
  return { update: { build, name: expectedName, url, sha256 }, reason: null };
}
