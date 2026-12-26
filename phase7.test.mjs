/* تست فاز ۷: سبد محلی چندگانه، تراکنش‌ها، میانگین موزون، سود، فاکتور، قفل و پشتیبان رمزگذاری‌شده */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(resolve(ROOT, p), 'utf8').replace(/^\uFEFF/, '');
const coreCode = read('portfolio-core.js');
const P = await import('data:text/javascript;base64,' + Buffer.from(coreCode).toString('base64'));

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}
function close(got, want, eps = 1e-6) {
  return Number.isFinite(got) && Math.abs(got - want) <= Math.max(eps, Math.abs(want) * 1e-12);
}
function eqClose(name, got, want, eps = 1e-6) {
  check(name, close(got, want, eps), `got=${got} want=${want}`);
}

const T0 = Date.UTC(2026, 1, 1, 12, 0, 0);
const G = 27000000;

// ---------- ۱) ساخت سبدها ----------
let r = P.createEmptyDb();
check('empty db has v1 and empty arrays', r.v === 1 && r.portfolios.length === 0 && r.transactions.length === 0 && r.security.locked === false);
check('add portfolio validation rejects empty name', P.addPortfolio(r, { name: '   ' }).error === 'invalid_name');
let add1 = P.addPortfolio(r, { id: 'p1', name: 'سبد اول', createdAt: 1 });
check('add first portfolio ok and active', add1.ok && add1.db.activeId === 'p1' && add1.db.portfolios.length === 1);
let db = add1.db;
check('duplicate portfolio id rejected', P.addPortfolio(db, { id: 'p1', name: 'دیگر' }).error === 'duplicate_portfolio');
let add2 = P.addPortfolio(db, { id: 'p2', name: 'سبد دوم', createdAt: 2 });
check('add second portfolio ok without changing active', add2.ok && add2.db.activeId === 'p1' && add2.db.portfolios.length === 2);
db = add2.db;
check('setActivePortfolio validates id', P.setActivePortfolio(db, 'nope').ok === false &&
  P.setActivePortfolio(db, 'p2').db.activeId === 'p2');

// ---------- ۲) خرید و میانگین موزون مستقل ----------
const buy1 = { id: 't1', type: 'buy', portfolioId: 'p1', at: T0, weight: 10, pricePerGram: 25000000, fee: 500000, invoiceNo: 'INV-1', party: 'فروشنده اول' };
let res = P.addTransaction(db, buy1);
check('buy transaction ok', res.ok && res.db.transactions.length === 1);
db = res.db;
const refCost1 = 10 * 25000000 + 500000;
let s1 = P.computePortfolio(db, 'p1', G);
eqClose('buy weight', s1.weight, 10);
eqClose('buy cost includes fee', s1.cost, refCost1);
eqClose('buy weighted average', s1.avgCostPerGram, refCost1 / 10);
eqClose('buy current value', s1.currentValue, 10 * G);
eqClose('buy unrealized profit', s1.unrealizedProfit, 10 * G - refCost1);
check('buy realized profit is zero', close(s1.realizedProfit, 0));

const buy2 = { id: 't2', type: 'buy', portfolioId: 'p1', at: T0 + 1000, weight: 5, pricePerGram: 26000000, fee: 0 };
db = P.addTransaction(db, buy2).db;
const refWeight2 = 15;
const refCost2 = refCost1 + 5 * 26000000;
const refAvg2 = refCost2 / refWeight2;
let s2 = P.computePortfolio(db, 'p1', G);
eqClose('second buy weight', s2.weight, refWeight2);
eqClose('second buy cost', s2.cost, refCost2);
eqClose('weighted average across buys', s2.avgCostPerGram, refAvg2);

// ---------- ۳) فروش جزئی، سود محقق‌شده و رد فروش بیش از موجودی ----------
const sell1 = { id: 't3', type: 'sell', portfolioId: 'p1', at: T0 + 2000, weight: 4, pricePerGram: 28000000, fee: 200000, invoiceNo: 'INV-2', party: 'خریدار' };
res = P.addTransaction(db, sell1);
check('partial sell ok', res.ok);
db = res.db;
const refSellProceeds = 4 * 28000000 - 200000;
const refSellCostOut = refAvg2 * 4;
const refRealized1 = refSellProceeds - refSellCostOut;
const refRemainWeight = 15 - 4;
const refRemainCost = refCost2 - refSellCostOut;
let s3 = P.computePortfolio(db, 'p1', G);
eqClose('partial sell remaining weight', s3.weight, refRemainWeight);
eqClose('partial sell remaining cost', s3.cost, refRemainCost);
eqClose('partial sell keeps weighted average', s3.avgCostPerGram, refAvg2);
eqClose('partial sell realized profit', s3.realizedProfit, refRealized1);
check('partial sell fees tracked', close(s3.totalFees, 500000 + 200000));
eqClose('partial sell unrealized profit', s3.unrealizedProfit, refRemainWeight * G - refRemainCost);

const beforeOverSell = JSON.stringify(db);
const over = P.addTransaction(db, { id: 't-over', type: 'sell', portfolioId: 'p1', at: T0 + 3000, weight: 12, pricePerGram: 29000000, fee: 0 });
check('oversell rejected and db unchanged', !over.ok && over.error === 'insufficient_weight' && JSON.stringify(db) === beforeOverSell);
check('oversell result reports portfolio', over.portfolioId === 'p1');

// ---------- ۴) ورود تکراری و فاکتور تکراری ----------
const dupId = P.addTransaction(db, { ...buy2, at: T0 + 4000 });
check('duplicate transaction id rejected', !dupId.ok && dupId.error === 'duplicate_id');
const dupInvoice = P.addTransaction(db, { id: 't-dup-inv', type: 'buy', portfolioId: 'p1', at: T0 + 5000, weight: 1, pricePerGram: 25000000, invoiceNo: 'INV-1' });
check('duplicate invoice number rejected in same portfolio', !dupInvoice.ok && dupInvoice.error === 'duplicate_invoice');
const otherPortfolioSameInvoice = P.addTransaction(db, { id: 't-other-inv', type: 'buy', portfolioId: 'p2', at: T0 + 6000, weight: 1, pricePerGram: 25000000, invoiceNo: 'INV-1' });
check('same invoice number allowed in another portfolio', otherPortfolioSameInvoice.ok);
// این خرید آزمایشی را نگه نمی‌داریم تا محاسبه‌های بعدی ساده بماند؛ از db اصلی استفاده می‌کنیم.

// ---------- ۵) انتقال بین سبدها ----------
const tr = { id: 'tr1', type: 'transfer', fromId: 'p1', toId: 'p2', at: T0 + 7000, weight: 3, fee: 100000 };
res = P.addTransaction(db, tr);
check('transfer ok', res.ok);
db = res.db;
const refTransferCost = refAvg2 * 3;
const refP1Weight = refRemainWeight - 3;
const refP1Cost = refRemainCost - refTransferCost;
const refP2Weight = 3;
const refP2Cost = refTransferCost + 100000;
const p1AfterTr = P.computePortfolio(db, 'p1', G);
const p2AfterTr = P.computePortfolio(db, 'p2', G);
eqClose('transfer source weight', p1AfterTr.weight, refP1Weight);
eqClose('transfer source cost', p1AfterTr.cost, refP1Cost);
eqClose('transfer destination weight', p2AfterTr.weight, refP2Weight);
eqClose('transfer destination cost includes transfer fee', p2AfterTr.cost, refP2Cost);
eqClose('transfer destination average', p2AfterTr.avgCostPerGram, refP2Cost / refP2Weight);
check('transfer does not change realized profit', close(p2AfterTr.realizedProfit, 0) && close(p1AfterTr.realizedProfit, refRealized1));
check('transfer preserves total weight', close(p1AfterTr.weight + p2AfterTr.weight, refRemainWeight));
const trSame = P.addTransaction(db, { id: 'tr-same', type: 'transfer', fromId: 'p1', toId: 'p1', at: T0 + 8000, weight: 1 });
check('transfer to same portfolio rejected', !trSame.ok);
const trOver = P.addTransaction(db, { id: 'tr-over', type: 'transfer', fromId: 'p1', toId: 'p2', at: T0 + 8000, weight: 100 });
check('transfer over balance rejected', !trOver.ok && trOver.error === 'insufficient_weight');
const trUnknown = P.addTransaction(db, { id: 'tr-unknown', type: 'transfer', fromId: 'p1', toId: 'nope', at: T0 + 8000, weight: 1 });
check('transfer to unknown portfolio rejected', !trUnknown.ok && trUnknown.error === 'unknown_portfolio');

// ---------- ۶) هزینه ----------
const feeTx = { id: 'fee1', type: 'fee', portfolioId: 'p1', at: T0 + 9000, amount: 300000, note: 'هزینه نگهداری' };
res = P.addTransaction(db, feeTx);
check('fee transaction ok', res.ok);
db = res.db;
const refRealizedAfterFee = refRealized1 - 300000;
const p1AfterFee = P.computePortfolio(db, 'p1', G);
eqClose('fee reduces realized profit', p1AfterFee.realizedProfit, refRealizedAfterFee);
eqClose('fee tracked in expenses', p1AfterFee.expenses, 300000);
eqClose('fee weight unchanged', p1AfterFee.weight, refP1Weight);
eqClose('fee total fees include all fees', p1AfterFee.totalFees, 500000 + 200000 + 100000 + 300000);
check('fee invoice not allowed', P.buildInvoice(db, 'fee1').error === 'not_invoiceable');

// ---------- ۷) سود محقق‌نشده/کل و جمع سبدها ----------
const p1Final = P.computePortfolio(db, 'p1', G);
eqClose('unrealized profit final', p1Final.unrealizedProfit, refP1Weight * G - refP1Cost);
eqClose('total profit final', p1Final.totalProfit, refRealizedAfterFee + (refP1Weight * G - refP1Cost));
const all = P.computeAllPortfolios(db, G);
check('computeAll ok with two portfolios', all.ok && all.items.length === 2);
eqClose('all total weight', all.totals.weight, refP1Weight + refP2Weight);
eqClose('all total cost includes transfer fee', all.totals.cost, refP1Cost + refP2Cost);
eqClose('all realized profit only p1', all.totals.realizedProfit, refRealizedAfterFee);
eqClose('all current value', all.totals.currentValue, (refP1Weight + refP2Weight) * G);
eqClose('all total profit', all.totals.totalProfit, refRealizedAfterFee + all.totals.unrealizedProfit);
const noRate = P.computePortfolio(db, 'p1', 0);
check('no current rate leaves current/unrealized/total null but realized intact', noRate.ok &&
  noRate.currentValue === null && noRate.unrealizedProfit === null && noRate.totalProfit === null &&
  close(noRate.realizedProfit, refRealizedAfterFee));

// فروش کامل سبد دوم: وزن و بهای تمام‌شده صفر و سود محقق‌شده کامل
const sellAllP2 = P.addTransaction(db, { id: 'sell-all-p2', type: 'sell', portfolioId: 'p2', at: T0 + 10000, weight: 3, pricePerGram: 30000000, fee: 0 });
check('sell all of portfolio ok', sellAllP2.ok);
const db2 = sellAllP2.db;
const p2Empty = P.computePortfolio(db2, 'p2', G);
eqClose('sell all leaves zero weight', p2Empty.weight, 0);
eqClose('sell all leaves zero cost', p2Empty.cost, 0);
check('sell all avg is zero', p2Empty.avgCostPerGram === 0);
eqClose('sell all realized profit', p2Empty.realizedProfit, 3 * 30000000 - refP2Cost);

// ---------- ۸) فاکتور ----------
const invBuy = P.buildInvoice(db, 't1');
check('buy invoice ok with number/party/portfolio', invBuy.ok && invBuy.invoiceNo === 'INV-1' &&
  invBuy.party === 'فروشنده اول' && invBuy.portfolioName === 'سبد اول' && invBuy.type === 'buy' && invBuy.at === T0);
eqClose('buy invoice amount', invBuy.amount, 10 * 25000000);
eqClose('buy invoice total = amount + fee', invBuy.total, 10 * 25000000 + 500000);
const invSell = P.buildInvoice(db, 't3');
eqClose('sell invoice amount', invSell.amount, 4 * 28000000);
eqClose('sell invoice total = amount - fee', invSell.total, 4 * 28000000 - 200000);
check('invoice unknown transaction rejected', P.buildInvoice(db, 'nope').error === 'unknown_transaction');
const p1Invoices = P.listInvoices(db, 'p1');
const p2Invoices = P.listInvoices(db, 'p2');
check('invoice list filters by portfolio and invoiceNo', p1Invoices.length === 2 && p1Invoices.every(tx => tx.invoiceNo) &&
  p2Invoices.length === 0);
const txListP1 = P.listTransactions(db, 'p1');
check('transaction list includes buy/sell/fee and transfer from/to', txListP1.length === 5 &&
  txListP1.some(tx => tx.type === 'transfer' && tx.fromId === 'p1'));
const txListP2 = P.listTransactions(db, 'p2');
check('destination transaction list includes transfer', txListP2.length === 1 && txListP2[0].type === 'transfer' && txListP2[0].toId === 'p2');

// ---------- ۹) نرمال‌سازی و ورودی نامعتبر ----------
check('normalize null returns empty db', P.normalizePortfolioDb(null).portfolios.length === 0);
check('normalize corrupt returns empty db', P.normalizePortfolioDb({ v: 1, portfolios: 'x' }).portfolios.length === 0);
check('addTransaction rejects negative weight', P.addTransaction(db, { id: 'bad1', type: 'buy', portfolioId: 'p1', weight: -1, pricePerGram: G }).ok === false);
check('addTransaction rejects zero weight', P.addTransaction(db, { id: 'bad2', type: 'buy', portfolioId: 'p1', weight: 0, pricePerGram: G }).ok === false);
check('addTransaction rejects negative fee', P.addTransaction(db, { id: 'bad3', type: 'buy', portfolioId: 'p1', weight: 1, pricePerGram: G, fee: -5 }).ok === false);
check('addTransaction rejects bad type', P.addTransaction(db, { id: 'bad4', type: 'gift', portfolioId: 'p1', weight: 1, pricePerGram: G }).ok === false);
check('addTransaction rejects unknown portfolio', P.addTransaction(db, { id: 'bad5', type: 'buy', portfolioId: 'nope', weight: 1, pricePerGram: G }).error === 'unknown_portfolio');
check('addTransaction rejects fee amount zero', P.addTransaction(db, { id: 'bad6', type: 'fee', portfolioId: 'p1', amount: 0 }).ok === false);
check('addTransaction rejects invalid date', P.addTransaction(db, { id: 'bad7', type: 'buy', portfolioId: 'p1', at: 5, weight: 1, pricePerGram: G }).ok === false);
check('replay reports invalid transaction if forced', (() => {
  const raw = { v: 1, activeId: 'p1', portfolios: [{ id: 'p1', name: 'x' }], transactions: [{ id: 'x', type: 'sell', portfolioId: 'p1', at: T0, weight: 1, pricePerGram: G }] };
  return P.parsePortfolioDb(raw).error === 'insufficient_weight';
})());
check('activeId fallback to first portfolio', (() => {
  const raw = { v: 1, activeId: 'missing', portfolios: [{ id: 'p1', name: 'x' }], transactions: [] };
  const parsed = P.parsePortfolioDb(raw);
  return parsed.ok && parsed.db.activeId === 'p1';
})());

// ---------- ۱۰) خروجی/ورودی و بازیابی روی محیط خالی ----------
const exported = P.serializePortfolioExport(db);
const exportedObj = JSON.parse(exported);
check('export format/version', exportedObj.format === P.BACKUP_EXPORT_FORMAT && exportedObj.v === P.BACKUP_VERSION);
check('export strips security/pin fields', !('security' in exportedObj) && !exported.includes('pinHash') && !exported.includes('pinSalt'));
const imported = P.parsePortfolioImport(exported);
check('import ok on empty environment', imported.ok && imported.db.portfolios.length === 2 && imported.db.transactions.length === db.transactions.length);
check('imported activeId preserved', imported.db.activeId === db.activeId);
eqClose('imported p1 balance rebuilt from transactions', P.computePortfolio(imported.db, 'p1', G).weight, P.computePortfolio(db, 'p1', G).weight);
eqClose('imported realized profit preserved', P.computePortfolio(imported.db, 'p1', G).realizedProfit, P.computePortfolio(db, 'p1', G).realizedProfit);
check('import rejects invalid JSON', P.parsePortfolioImport('{bad').error === 'invalid_json');
check('import rejects wrong format', P.parsePortfolioImport(JSON.stringify({ format: 'other', v: 1 })).error === 'invalid_format');
check('import rejects unsupported version', P.parsePortfolioImport(JSON.stringify({ ...exportedObj, v: 99 })).error === 'unsupported_version');
check('import rejects duplicate transaction ids', (() => {
  const bad = JSON.parse(exported); bad.transactions.push(bad.transactions[0]);
  return P.parsePortfolioImport(JSON.stringify(bad)).error === 'invalid_or_duplicate_transaction';
})());
check('import rejects oversell ledger', (() => {
  const bad = { format: P.BACKUP_EXPORT_FORMAT, v: 1, activeId: 'p1', portfolios: [{ id: 'p1', name: 'تنها', createdAt: 0 }],
    transactions: [{ id: 's1', type: 'sell', portfolioId: 'p1', at: T0, weight: 1, pricePerGram: G }] };
  return P.parsePortfolioImport(JSON.stringify(bad)).error === 'insufficient_weight';
})());
check('import rejects empty portfolios', P.parsePortfolioImport(JSON.stringify({ format: P.BACKUP_EXPORT_FORMAT, v: 1, portfolios: [], transactions: [] })).error === 'no_portfolios');
check('import accepts raw db without export format', P.parsePortfolioImport(JSON.stringify({ v: 1, activeId: 'p1', portfolios: [{ id: 'p1', name: 'x' }], transactions: [] })).ok === true);

// ---------- ۱۱) پشتیبان رمزگذاری‌شده ----------
const enc = await P.encryptPortfolioBackup(db, 'pass-1234', { iterations: 1000 });
check('encrypted backup ok', enc.ok && typeof enc.text === 'string');
const env = JSON.parse(enc.text);
check('backup envelope metadata', env.format === P.BACKUP_FORMAT && env.v === P.BACKUP_VERSION && env.kdf === 'PBKDF2-SHA256' &&
  env.cipher === 'AES-GCM' && env.iterations === 1000 && typeof env.salt === 'string' && typeof env.iv === 'string' && typeof env.data === 'string');
check('encrypted backup has no plaintext portfolio/transaction data', !enc.text.includes('سبد اول') && !enc.text.includes('INV-1') && !('transactions' in env));
const dec = await P.decryptPortfolioBackup(enc.text, 'pass-1234');
check('decrypt ok and restores portfolios/transactions', dec.ok && dec.db.portfolios.length === db.portfolios.length &&
  dec.db.transactions.length === db.transactions.length);
eqClose('decrypted p1 balance matches primary', P.computePortfolio(dec.db, 'p1', G).weight, P.computePortfolio(db, 'p1', G).weight);
eqClose('decrypted realized profit matches primary', P.computePortfolio(dec.db, 'p1', G).realizedProfit, P.computePortfolio(db, 'p1', G).realizedProfit);
check('decrypted db has no pin lock', dec.db.security.locked === false && dec.db.security.pinHash === null);
const wrong = await P.decryptPortfolioBackup(enc.text, 'wrong-pass');
check('wrong backup password rejected', !wrong.ok && wrong.error === 'wrong_password');
const weak = await P.encryptPortfolioBackup(db, '123');
check('weak backup password rejected', !weak.ok && weak.error === 'weak_passphrase');
const weakDec = await P.decryptPortfolioBackup(enc.text, '123');
check('decrypt rejects weak password', !weakDec.ok && weakDec.error === 'weak_passphrase');
const tampered = JSON.parse(enc.text);
tampered.data = tampered.data.slice(0, -4) + (tampered.data.endsWith('AAAA') ? 'BBBB' : 'AAAA');
const badCipher = await P.decryptPortfolioBackup(JSON.stringify(tampered), 'pass-1234');
check('tampered ciphertext rejected', !badCipher.ok && badCipher.error === 'wrong_password');
check('decrypt rejects invalid envelope', (await P.decryptPortfolioBackup('{"format":"x"}', 'pass-1234')).error === 'invalid_backup');
check('encrypt rejects invalid db', (await P.encryptPortfolioBackup(P.createEmptyDb(), 'pass-1234', { iterations: 1000 })).error === 'invalid_db');

// ---------- ۱۲) قفل با PIN ----------
const pinSet = await P.setPortfolioPin(db, '4826', { iterations: 1000 });
check('set pin ok and stores salt/hash/iterations', pinSet.ok && pinSet.db.security.locked === false &&
  typeof pinSet.db.security.pinSalt === 'string' && typeof pinSet.db.security.pinHash === 'string' &&
  pinSet.db.security.pinIterations === 1000);
check('pin plaintext is never stored', !JSON.stringify(pinSet.db.security).includes('4826'));
check('invalid pin rejected', (await P.setPortfolioPin(db, '12', { iterations: 1000 })).error === 'invalid_pin' &&
  (await P.setPortfolioPin(db, 'abcd', { iterations: 1000 })).error === 'invalid_pin');
const locked = P.lockPortfolio(pinSet.db);
check('lock ok', locked.ok && locked.db.security.locked === true);
check('locked db rejects addTransaction', P.addTransaction(locked.db, { id: 'lock-tx', type: 'buy', portfolioId: 'p1', weight: 1, pricePerGram: G }).error === 'locked');
check('locked db rejects addPortfolio', P.addPortfolio(locked.db, { name: 'جدید' }).error === 'locked');
check('locked db rejects setPortfolioPin', (await P.setPortfolioPin(locked.db, '9999', { iterations: 1000 })).error === 'locked');
const wrongUnlock = await P.unlockPortfolio(locked.db, '0000');
check('wrong pin does not unlock', !wrongUnlock.ok && wrongUnlock.error === 'wrong_pin' && locked.db.security.locked === true);
const unlocked = await P.unlockPortfolio(locked.db, '4826');
check('correct pin unlocks and keeps pin hash', unlocked.ok && unlocked.db.security.locked === false && !!unlocked.db.security.pinHash);
check('unlocked db allows adding transaction', P.addTransaction(unlocked.db, { id: 'after-unlock', type: 'buy', portfolioId: 'p1', at: T0 + 11000, weight: 1, pricePerGram: G }).ok === true);
check('lock without pin rejected', P.lockPortfolio(P.createEmptyDb()).error === 'no_pin');
check('normalize preserves locked security', (() => {
  const raw = JSON.parse(JSON.stringify(locked.db));
  const norm = P.normalizePortfolioDb(raw);
  return norm.security.locked === true && norm.security.pinHash === locked.db.security.pinHash;
})());

// ---------- ۱۳) قرارداد رابط کاربری، آفلاین و مستندات ----------
const index = read('index.html');
const portfolioJs = read('portfolio.js');
const sw = read('sw.js');
const trialHtml = read('trial.html');
for (const id of ['page-portfolio', 'pf-locked', 'pf-unlocked', 'pf-list', 'pf-new-name', 'pf-add', 'pf-summary', 'pf-type',
  'pf-to', 'pf-weight', 'pf-price', 'pf-fee', 'pf-amount', 'pf-invoice', 'pf-party', 'pf-note', 'pf-add-tx', 'pf-tx-list',
  'pf-invoice-select', 'pf-invoice-view', 'pf-pin-new', 'pf-lock-set', 'pf-lock-btn', 'pf-pin-unlock', 'pf-unlock-btn',
  'pf-export-btn', 'pf-backup-pass', 'pf-backup-btn', 'pf-restore-file', 'pf-restore-btn', 'pf-backup-msg']) {
  check('index/trial has portfolio element: ' + id, index.includes('id="' + id + '"') && trialHtml.includes('id="' + id + '"'));
}
check('index/trial has portfolio tab button', index.includes('data-tab="portfolio"') && trialHtml.includes('data-tab="portfolio"'));
check('portfolio.js uses core storage and all feature functions', ['C.normalizePortfolioDb', 'C.addPortfolio', 'C.addTransaction',
  'C.computePortfolio', 'C.listTransactions', 'C.listInvoices', 'C.buildInvoice', 'C.setPortfolioPin', 'C.lockPortfolio',
  'C.unlockPortfolio', 'C.serializePortfolioExport', 'C.parsePortfolioImport', 'C.encryptPortfolioBackup',
  'C.decryptPortfolioBackup'].every(fn => portfolioJs.includes(fn)) && portfolioJs.includes('LS_PORTFOLIO') && portfolioJs.includes('storageSet'));
check('portfolio UI/core are offline with no network calls', !portfolioJs.includes('fetch(') && !portfolioJs.includes('XMLHttpRequest') &&
  !coreCode.includes('fetch(') && !coreCode.includes('XMLHttpRequest') && !coreCode.includes('https://'));
check('portfolio wired into app/render/config/sw', read('app.js').includes('initPortfolio') &&
  read('render.js').includes('renderPortfolio') && read('config.js').includes('LS_PORTFOLIO') &&
  sw.includes('./portfolio-core.js') && sw.includes('./portfolio.js') && sw.includes('app.js?v=34'));
check('CI runs phase7 tests and repo lists it', read('.github/workflows/test.yml').includes('phase7.test.mjs') &&
  read('repo.test.mjs').includes('phase7.test.mjs'));
check('phase 7 spec and formula docs exist', existsSync(resolve(ROOT, 'docs/specs/phase-07.md')) &&
  read('docs/formulas.md').includes('replayPortfolioDb') && read('docs/architecture.md').includes('portfolio-core.js'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
