/* تست سازگاری و مهاجرت داده‌های ذخیره‌شده نسخه قبلی — اجرا با Node */
import { readFileSync } from 'node:fs';

const load = async p => {
  const code = readFileSync(new URL(p, import.meta.url), 'utf8');
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
};
const freshnessUrl = 'data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('./freshness-core.js', import.meta.url), 'utf8')).toString('base64');
const configCode = readFileSync(new URL('./config.js', import.meta.url), 'utf8')
  .replace("from './freshness-core.js'", "from '" + freshnessUrl + "'");
const config = await import('data:text/javascript;base64,' + Buffer.from(configCode).toString('base64'));
const { normalizeSettings, normalizeLive, validTime } = await load('./storage-core.js');
const { normalizeAlertsData, emptyAlerts } = await load('./alerts-core.js');

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}
const D = config.DEFAULTS;

// تنظیمات نسخه قدیمی: فقط مظنه ذخیره شده بود
const oldMazaneh = normalizeSettings({ mazaneh: 114098000, mazanehAt: Date.now() - 1000, ojrat: 5 }, D);
check('old mazaneh-only settings reset manual 18k rate', oldMazaneh.geram18 === D.geram18 && oldMazaneh.geram18At === null);
check('old mazaneh migration keeps valid other fields', oldMazaneh.ojrat === 5 && oldMazaneh.sood === D.sood);

// تنظیمات نسخه فعلی با geram18 ذخیره‌شده
const now = Date.now() - 5000;
const cur = normalizeSettings({ geram18: 24846500, geram18At: now, ojrat: 0, sood: 12, tax: 9, fee: 2, auto: false,
  coins: { emami: 250000000, bahar: 240000000, half: 130000000, quarter: 72000000, gram: 35000000 } }, D);
check('current settings preserved', cur.geram18 === 24846500 && cur.geram18At === now && cur.auto === false && cur.fee === 2);
check('old baharOld field is ignored', !('baharOld' in cur.coins));

// مقادیر خراب/خارج از بازه به پیش‌فرض امن برمی‌گردند
const bad = normalizeSettings({ geram18: -5, ojrat: 500, sood: 'x', tax: null, fee: 1, auto: 'yes', coins: { emami: 0 } }, D);
check('invalid settings fall back safely',
  bad.geram18 === D.geram18 && bad.ojrat === D.ojrat && bad.sood === D.sood && bad.tax === D.tax &&
  bad.fee === 1 && bad.auto === D.auto && bad.coins.emami === D.coins.emami);
check('corrupt settings input returns defaults', normalizeSettings(null, D).geram18 === D.geram18 &&
  normalizeSettings('bad', D).sood === D.sood);

// نرخ ذخیره‌شده نسخه قدیمی (بدون mithqal/bbCoins)
const oldLive = normalizeLive({ geram18: 24800000, at: now, src: 'backup-a', coinEmami: 250000000,
  fx: { usd: 290000 }, fxMeta: { usd: { src: 'backup-a', at: now } } });
check('old live record still valid', oldLive && oldLive.geram18 === 24800000 && oldLive.mithqal === null &&
  oldLive.bbCoins === null && oldLive.fx.usd === 290000 && oldLive.coinAt === now);
check('invalid live returns null', normalizeLive({ geram18: 1, at: now }) === null &&
  normalizeLive({ geram18: 24800000, at: 'bad' }) === null && normalizeLive(null) === null);

const newLive = normalizeLive({ geram18: 24846484, mithqal: 107700000, at: now, src: 'primary',
  coinEmami: 253000000, coinAt: now, bbUsdBuy: 290300, fx: { usd: 290500, usdt: 290600 },
  fxMeta: { usd: { src: 'primary', at: now }, usdt: { src: 'usdt', at: now } },
  bbCoins: { emami: { sell: 253000000, buy: 249000000 }, gram: { sell: 36000000, buy: 34000000 }, at: now } });
check('new live record fields preserved', newLive.mithqal === 107700000 && newLive.bbUsdBuy === 290300 &&
  newLive.bbCoins.emami.sell === 253000000 && newLive.bbCoins.gram.buy === 34000000);

// هشدارهای نسخه قبلی
const alerts = normalizeAlertsData({ gold: { hi: 26000000, lo: 20000000 }, coin: { hi: null, lo: 100000000 },
  fired: { 'gold-hi': true } });
check('legacy alerts thresholds and fired preserved', alerts.gold.hi === 26000000 && alerts.coin.lo === 100000000 &&
  alerts.coin.hi === null && alerts.fired['gold-hi'] === true);
const badAlerts = normalizeAlertsData({ gold: { hi: -1, lo: 'x' }, coin: null, fired: 'bad' });
check('invalid alerts sanitized', badAlerts.gold.hi === null && badAlerts.gold.lo === null &&
  badAlerts.coin.hi === null && Object.keys(badAlerts.fired).length === 0);
check('null alerts returns empty v2 structure', JSON.stringify(normalizeAlertsData(null)) === JSON.stringify(emptyAlerts()) &&
  normalizeAlertsData(null).v === 2 && normalizeAlertsData(null).quiet.enabled === false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
