/* تست هماهنگی نسخه‌ها، کش، فایل‌های تریال/TWA و CI — اجرا با Node */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTrialHtml, TRIAL_JS_VERSION } from './scripts/mk-trial.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(resolve(ROOT, p), 'utf8').replace(/^\uFEFF/, '');

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}
function parseArray(src, name, env) {
  const m = new RegExp('const ' + name + ' = \\[([\\s\\S]*?)\\];').exec(src);
  if (!m) throw new Error('array not found: ' + name);
  const out = [];
  const re = /'([^']+)'|\.\.\.([A-Z]+)/g;
  let t;
  while ((t = re.exec(m[1]))) {
    if (t[1] != null) out.push(t[1]);
    else if (env[t[2]]) out.push(...env[t[2]]);
    else throw new Error('unknown spread: ' + t[2]);
  }
  return out;
}

const index = read('index.html');
const sw = read('sw.js');
const config = read('config.js');
const trialJs = read('trial.js');
const trialHtml = read('trial.html');

const ver = re => { const m = re.exec(index); if (!m) throw new Error('version missing: ' + re); return m[1]; };
const cssV = ver(/styles\.css\?v=(\d+)/);
const appV = ver(/app\.js\?v=(\d+)/);
const engineV = ver(/engine\.js\?v=(\d+)/);

const env = {};
for (const name of ['MODULES', 'TRIAL', 'ASSETS', 'REQUIRED']) env[name] = parseArray(sw, name, env);
const { MODULES, TRIAL, ASSETS, REQUIRED } = env;

check('index references app version in sw MODULES', MODULES.includes('./app.js?v=' + appV));
check('index references engine version in sw ASSETS/REQUIRED', ASSETS.includes('./engine.js?v=' + engineV) && REQUIRED.includes('./engine.js?v=' + engineV));
check('index references styles version in sw ASSETS/REQUIRED', ASSETS.includes('./styles.css?v=' + cssV) && REQUIRED.includes('./styles.css?v=' + cssV));
check('sw REQUIRED and ASSETS have no conflicting versioned asset',
  (() => {
    const seen = new Map();
    for (const list of [ASSETS, REQUIRED]) for (const item of list) {
      const m = /^\.\/([^?]+)\?v=(\d+)$/.exec(item);
      if (!m) continue;
      if (seen.has(m[1]) && seen.get(m[1]) !== m[2]) return false;
      seen.set(m[1], m[2]);
    }
    return true;
  })());
check('every MODULES/TRIAL request maps to an existing file',
  [...MODULES, ...TRIAL].every(p => existsSync(resolve(ROOT, p.split('?')[0].replace(/^\.\//, '')))));
check('sw cache name has versioned key', /const CACHE = 'goldyab-v\d+';/.test(sw));

check('trial.js version matches generator', TRIAL.includes('./trial.js?v=' + TRIAL_JS_VERSION));
check('trial.js imports current app.js version', trialJs.includes("import('./app.js?v=" + appV + "')"));
check('index app version matches trial.js app version', trialJs.includes('./app.js?v=' + appV));
check('trial.html has current trial script', trialHtml.includes('trial.js?v=' + TRIAL_JS_VERSION));

const generatedTrial = buildTrialHtml(index);
check('trial.html matches generator output',
  trialHtml.replace(/\r\n/g, '\n') === generatedTrial.replace(/\r\n/g, '\n'));

const appVersion = /APP_VERSION = '([^']+)'/.exec(config)?.[1];
const appBuild = Number(/APP_BUILD = (\d+)/.exec(config)?.[1]);
for (const file of ['twa/twa-manifest.json', 'twa/twa-manifest-trial.json']) {
  const m = JSON.parse(read(file));
  check(file + ' version/build matches config', m.appVersion === appVersion && Number(m.appVersionCode) === appBuild,
    `${m.appVersion}/${m.appVersionCode} vs ${appVersion}/${appBuild}`);
  check(file + ' startUrl has matching native params',
    String(m.startUrl).includes('native_build=' + appBuild) && String(m.startUrl).includes('native_version=' + appVersion));
}

const workflow = read('.github/workflows/test.yml');
check('sw includes freshness-core.js module', MODULES.includes('./freshness-core.js'));
check('config imports shared freshness core', /from '\.\/freshness-core\.js'/.test(read('config.js')));
check('web network and alerts use shared freshness rules',
  read('net.js').includes('isAcceptableTime') && read('alerts.js').includes('isAlertPriceFresh') &&
  read('live.js').includes('shouldReplaceLive'));

for (const test of ['engine.test.js', 'trial-core.test.mjs', 'upgrade.test.mjs', 'repo.test.mjs', 'finance.test.mjs', 'phase3.test.mjs', 'phase4.test.mjs', 'phase5.test.mjs', 'phase6.test.mjs', 'phase7.test.mjs', 'phase8.test.mjs', 'phase9.test.mjs', 'phase10.test.mjs', 'check-release.mjs', 'pure-test.php', 'license-pure-test.php']) {
  check('CI runs ' + test, workflow.includes(test));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
