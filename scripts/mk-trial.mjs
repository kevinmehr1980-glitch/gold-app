#!/usr/bin/env node
/* ساخت trial.html از index.html با تفاوت‌های عمدی نسخه آزمایشی */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TRIAL_JS_VERSION = '12';

export function buildTrialHtml(indexSource, trialJsVersion = TRIAL_JS_VERSION) {
  let c = String(indexSource).replace(/^\uFEFF/, '');
  const must = (s) => { if (!c.includes(s)) throw new Error('missing: ' + s); };
  must("connect-src 'self' https://raw.githubusercontent.com");
  c = c.replace("connect-src 'self' https://raw.githubusercontent.com",
    "connect-src 'self' https://amin.ovh https://raw.githubusercontent.com");
  must('<link rel="manifest" href="manifest.json">');
  c = c.replace('<link rel="manifest" href="manifest.json">', '<link rel="manifest" href="trial-manifest.json">');
  must('<link rel="stylesheet" href="styles.css?v=');
  c = c.replace(/<link rel="stylesheet" href="(styles\.css\?v=\d+)">/,
    '<link rel="stylesheet" href="$1">\n<link rel="stylesheet" href="trial.css?v=2">');
  must('<body class="loading">');
  c = c.replace('<body class="loading">', '<body class="loading trial-checking">');
  const appScript = /<script type="module" src="app\.js\?v=\d+"><\/script>/;
  if (!appScript.test(c)) throw new Error('app script tag not found');
  c = c.replace(appScript, `<script type="module" src="trial.js?v=${trialJsVersion}"></script>`);
  return c;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const index = readFileSync(resolve(root, 'index.html'), 'utf8');
  const out = buildTrialHtml(index);
  const target = resolve(root, 'trial.html');
  if (process.argv.includes('--check')) {
    const current = readFileSync(target, 'utf8').replace(/^\uFEFF/, '');
    const ok = current.replace(/\r\n/g, '\n') === out.replace(/\r\n/g, '\n');
    if (!ok) {
      console.error('trial.html با خروجی ژنراتور یکسان نیست؛ node scripts/mk-trial.mjs را اجرا کنید.');
      process.exit(1);
    }
    console.log('trial.html is in sync');
  } else {
    writeFileSync(target, out, 'utf8');
    console.log('wrote', target);
  }
}
