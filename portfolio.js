/* تب دارایی/سبد: چند سبد محلی، خرید، فروش جزئی، انتقال، هزینه، فاکتور، سود، قفل و پشتیبان (فاز ۷) */
import { state, LS_PORTFOLIO } from './config.js';
import { $ } from './util.js';
import { fa, fmt, unfa, gramText, stampFa } from './format.js';
import { setFieldError } from './input.js';
import { storageGet, storageSet } from './storage.js';
import { rates } from './rates.js';
import * as C from './portfolio-core.js';

const E = window.GoldEngine;
const fmtM = n => (n == null || !Number.isFinite(n) ? '—' : fmt(E.roundMoneyDisplay(n)));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const TYPE_LABEL = { buy: 'خرید', sell: 'فروش', transfer: 'انتقال', fee: 'هزینه' };
const ERR_TEXT = {
  locked: 'سبدها قفل است؛ اول باز کنید.',
  invalid_input: 'مقادیر واردشده نامعتبر است.',
  invalid_name: 'نام سبد را وارد کنید.',
  duplicate_portfolio: 'این شناسه سبد تکراری است.',
  duplicate_id: 'این تراکنش قبلاً ثبت شده است.',
  duplicate_invoice: 'شماره فاکتور در این سبد تکراری است.',
  insufficient_weight: 'وزن درخواستی از موجودی این سبد بیشتر است.',
  unknown_portfolio: 'سبد انتخاب‌شده پیدا نشد.',
  invalid_pin: 'رمز باید ۴ تا ۱۲ رقم باشد.',
  wrong_pin: 'رمز اشتباه است.',
  no_pin: 'اول یک رمز تعیین کنید.',
  weak_passphrase: 'رمز پشتیبان باید حداقل ۴ کاراکتر باشد.',
  wrong_password: 'رمز پشتیبان اشتباه است یا فایل خراب است.',
  invalid_backup: 'فایل پشتیبان معتبر نیست.',
  invalid_json: 'فایل JSON معتبر نیست.',
  invalid_format: 'فرمت فایل پشتیبان پشتیبانی نمی‌شود.',
  invalid_data: 'داده‌های داخل پشتیبان معتبر نیستند.',
  invalid_or_duplicate_transaction: 'تراکنش تکراری یا نامعتبر در فایل هست.',
  unsupported_version: 'نسخه فایل پشتیبان پشتیبانی نمی‌شود.',
  crypto_unavailable: 'رمزنگاری در این مرورگر در دسترس نیست.',
};
const errText = code => ERR_TEXT[code] || 'انجام نشد؛ دوباره بررسی کنید.';

function setMsg(id, text, isError = false) {
  const el = $(id); if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('neg', !!isError && !!text);
  el.setAttribute('role', text && isError ? 'alert' : 'status');
}
function saveDb(db) {
  state.portfolio = db;
  storageSet(LS_PORTFOLIO, JSON.stringify(db));
  if (typeof document !== 'undefined' && typeof CustomEvent === 'function') {
    document.dispatchEvent(new CustomEvent('goldyab:portfolio'));
  }
}
export function loadPortfolio() {
  let raw = null;
  try { raw = JSON.parse(storageGet(LS_PORTFOLIO) || 'null'); } catch (e) { raw = null; }
  return C.normalizePortfolioDb(raw);
}

function portfolioName(db, id) {
  const p = db.portfolios.find(x => x.id === id);
  return p ? p.name : '—';
}
function readOpt(id, { min = 0, max = 1e15, required = false } = {}) {
  const el = $(id), raw = el.value.trim();
  if (!raw) {
    setFieldError(el, required ? 'این مقدار را وارد کنید.' : '');
    return required ? null : 0;
  }
  const n = Number(unfa(raw));
  if (!Number.isFinite(n) || n < min || n > max) {
    setFieldError(el, `عددی بین ${fa(fmt(min))} تا ${fa(fmt(max))} وارد کنید.`);
    return null;
  }
  setFieldError(el, '');
  return n;
}

function syncTypeFields() {
  const type = $('pf-type').value;
  const show = (id, on) => { const el = $(id); if (el) el.hidden = !on; };
  show('pf-transfer-row', type === 'transfer');
  show('pf-weight-row', type !== 'fee');
  show('pf-price-row', type === 'buy' || type === 'sell');
  show('pf-fee-row', type !== 'fee');
  show('pf-amount-row', type === 'fee');
  show('pf-invoice-row', type === 'buy' || type === 'sell');
  show('pf-party-row', type === 'buy' || type === 'sell');
}

function txRow(tx, db, activeId) {
  let title = '', sub = '', value = '', neg = false;
  const feeText = tx.fee ? ` · هزینه ${fmtM(tx.fee)}` : '';
  const invText = tx.invoiceNo ? ` · فاکتور ${esc(tx.invoiceNo)}` : '';
  if (tx.type === 'buy') {
    title = `خرید ${gramText(tx.weight)}`;
    sub = `قیمت هر گرم ${fmtM(tx.pricePerGram)}${feeText}${invText} · ${stampFa(tx.at)}`;
    value = `${fmtM(tx.weight * tx.pricePerGram + (tx.fee || 0))} تومان`;
  } else if (tx.type === 'sell') {
    title = `فروش ${gramText(tx.weight)}`;
    sub = `قیمت هر گرم ${fmtM(tx.pricePerGram)}${feeText}${invText} · ${stampFa(tx.at)}`;
    value = `${fmtM(tx.weight * tx.pricePerGram - (tx.fee || 0))} تومان`;
  } else if (tx.type === 'transfer') {
    const out = tx.fromId === activeId;
    title = `${out ? 'انتقال به' : 'انتقال از'} ${esc(portfolioName(db, out ? tx.toId : tx.fromId))}`;
    sub = `${gramText(tx.weight)}${feeText} · ${stampFa(tx.at)}`;
    value = gramText(tx.weight);
  } else {
    title = 'هزینه';
    sub = `${esc(tx.note || '')}${tx.note ? ' · ' : ''}${stampFa(tx.at)}`;
    value = `${fmtM(tx.amount)} تومان`;
    neg = true;
  }
  if (tx.note && tx.type !== 'fee') sub = `${esc(tx.note)} · ${sub}`;
  return `<div class="rate-row"><span class="lbl">${title}<small>${sub}</small></span><span class="val${neg ? ' neg' : ''}">${value}</span></div>`;
}

function renderInvoiceView() {
  const db = state.portfolio;
  const sel = $('pf-invoice-select');
  const view = $('pf-invoice-view');
  const empty = $('pf-invoice-empty');
  const id = sel.value;
  const inv = C.buildInvoice(db, id);
  if (!id || !inv.ok) { view.hidden = true; empty.hidden = false; empty.textContent = 'فاکتوری ثبت نشده است.'; return; }
  empty.hidden = true; view.hidden = false;
  const typeLabel = inv.type === 'buy' ? 'خرید' : 'فروش';
  view.innerHTML = `
    <div class="line"><span>شماره فاکتور</span><span>${esc(inv.invoiceNo || '—')}</span></div>
    <div class="line"><span>طرف حساب</span><span>${esc(inv.party || '—')}</span></div>
    <div class="line dim"><span>${typeLabel} ${gramText(inv.weight)} · ${inv.portfolioName}</span><span>${stampFa(inv.at)}</span></div>
    <div class="line"><span>قیمت هر گرم</span><span>${fmtM(inv.pricePerGram)}</span></div>
    <div class="line"><span>مبلغ</span><span>${fmtM(inv.amount)}</span></div>
    <div class="line neg"><span>هزینه/کارمزد</span><span>${fmtM(inv.fee)}</span></div>
    <div class="line total"><span>${inv.type === 'buy' ? 'مبلغ قابل پرداخت' : 'مبلغ دریافتی'}</span><span>${fmtM(inv.total)} تومان</span></div>`;
}

function renderPortfolio() {
  const db = state.portfolio;
  if (!db) return;
  const locked = !!(db.security && db.security.locked);
  $('pf-unlocked').hidden = locked;
  $('pf-locked').hidden = !locked;
  if (locked) return;

  $('pf-list').innerHTML = db.portfolios.map(p =>
    `<button type="button" class="opt${p.id === db.activeId ? ' on' : ''}" data-id="${esc(p.id)}" aria-pressed="${p.id === db.activeId}">${esc(p.name)}</button>`).join('');
  const active = db.portfolios.find(p => p.id === db.activeId) || db.portfolios[0];
  const others = db.portfolios.filter(p => p.id !== (active && active.id));
  $('pf-to').innerHTML = others.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');

  if (active) {
    const sum = C.computePortfolio(db, active.id, rates().geram18);
    const summary = $('pf-summary');
    if (!sum.ok) summary.textContent = errText(sum.error);
    else {
      const profitLine = (label, value, cls = '') => `<div class="line ${cls}"><span>${label}</span><span>${value == null ? '—' : fmtM(value) + ' تومان'}</span></div>`;
      summary.innerHTML = `
        <div class="line dim"><span>سبد فعال</span><span>${esc(active.name)}</span></div>
        <div class="line"><span>موجودی</span><span>${gramText(sum.weight)}</span></div>
        <div class="line dim"><span>میانگین موزون خرید هر گرم</span><span>${fmtM(sum.avgCostPerGram)}</span></div>
        <div class="line dim"><span>بهای تمام‌شده</span><span>${fmtM(sum.cost)}</span></div>
        ${profitLine('ارزش روز', sum.currentValue)}
        ${profitLine('سود محقق‌شده', sum.realizedProfit, sum.realizedProfit > 0 ? 'pos' : (sum.realizedProfit < 0 ? 'neg' : ''))}
        ${profitLine('سود محقق‌نشده', sum.unrealizedProfit, sum.unrealizedProfit > 0 ? 'pos' : (sum.unrealizedProfit < 0 ? 'neg' : ''))}
        <div class="line total"><span>سود کل</span><span>${sum.totalProfit == null ? '—' : fmtM(sum.totalProfit) + ' تومان'}</span></div>
        <div class="line dim"><span>هزینه‌ها و کارمزدها</span><span>${fmtM(sum.totalFees)}</span></div>`;
    }

    const list = C.listTransactions(db, active.id);
    $('pf-tx-list').innerHTML = list.length
      ? list.map(tx => txRow(tx, db, active.id)).join('')
      : '<div class="hint">تراکنشی ثبت نشده است.</div>';

    const invoices = C.listInvoices(db, active.id);
    const sel = $('pf-invoice-select');
    const previous = sel.value;
    sel.parentElement.hidden = !invoices.length;
    if (invoices.length) {
      sel.innerHTML = invoices.map(tx =>
        `<option value="${esc(tx.id)}">${esc(tx.invoiceNo)} · ${TYPE_LABEL[tx.type]} ${gramText(tx.weight)} · ${stampFa(tx.at)}</option>`).join('');
      if (invoices.some(tx => tx.id === previous)) sel.value = previous;
    } else {
      sel.innerHTML = '';
    }
    renderInvoiceView();
  }

  $('pf-pin-setup').hidden = !!(db.security && db.security.pinHash);
  $('pf-lock-ready').hidden = !(db.security && db.security.pinHash);
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function clearTxInputs() {
  for (const id of ['pf-weight', 'pf-price', 'pf-fee', 'pf-amount', 'pf-invoice', 'pf-party', 'pf-note']) {
    const el = $(id); if (el) { el.value = ''; setFieldError(el, ''); }
  }
}

function addTransactionFromForm() {
  const db = state.portfolio;
  const type = $('pf-type').value;
  const note = $('pf-note').value.trim();
  const base = { type, at: Date.now(), note };
  if (type === 'transfer') {
    const weight = readOpt('pf-weight', { required: true, max: 1e7 });
    const fee = readOpt('pf-fee', { max: 1e15 });
    if (weight === null || fee === null) { setMsg('pf-tx-msg', 'مقادیر واردشده را درست کنید.', true); return; }
    base.fromId = db.activeId; base.toId = $('pf-to').value; base.weight = weight; base.fee = fee;
  } else if (type === 'fee') {
    const amount = readOpt('pf-amount', { required: true, max: 1e15 });
    if (amount === null) { setMsg('pf-tx-msg', 'مبلغ هزینه را درست وارد کنید.', true); return; }
    base.portfolioId = db.activeId; base.amount = amount;
  } else {
    const weight = readOpt('pf-weight', { required: true, max: 1e7 });
    const price = readOpt('pf-price', { required: true, max: 1e12 });
    const fee = readOpt('pf-fee', { max: 1e15 });
    if (weight === null || price === null || fee === null) { setMsg('pf-tx-msg', 'مقادیر واردشده را درست کنید.', true); return; }
    base.portfolioId = db.activeId; base.weight = weight; base.pricePerGram = price; base.fee = fee;
    base.invoiceNo = $('pf-invoice').value.trim();
    base.party = $('pf-party').value.trim();
  }
  const result = C.addTransaction(db, { ...base, id: C.newId('tx') });
  if (!result.ok) { setMsg('pf-tx-msg', errText(result.error), true); return; }
  saveDb(result.db);
  clearTxInputs();
  setMsg('pf-tx-msg', 'تراکنش ثبت شد.');
  renderPortfolio();
}

function bindEvents() {
  $('pf-list').addEventListener('click', e => {
    const btn = e.target.closest('button[data-id]'); if (!btn) return;
    const r = C.setActivePortfolio(state.portfolio, btn.dataset.id);
    if (!r.ok) { setMsg('pf-msg', errText(r.error), true); return; }
    saveDb(r.db); setMsg('pf-msg', ''); renderPortfolio();
  });
  $('pf-add').addEventListener('click', () => {
    const name = $('pf-new-name').value.trim();
    const r = C.addPortfolio(state.portfolio, { name });
    if (!r.ok) { setMsg('pf-msg', errText(r.error), true); return; }
    saveDb(r.db); $('pf-new-name').value = ''; setMsg('pf-msg', 'سبد اضافه شد.'); renderPortfolio();
  });
  $('pf-type').addEventListener('change', syncTypeFields);
  $('pf-add-tx').addEventListener('click', addTransactionFromForm);
  $('pf-invoice-select').addEventListener('change', renderInvoiceView);
  $('pf-lock-set').addEventListener('click', async () => {
    const pin = unfa($('pf-pin-new').value.trim());
    let r = await C.setPortfolioPin(state.portfolio, pin);
    if (!r.ok) { setMsg('pf-lock-msg', errText(r.error), true); return; }
    r = C.lockPortfolio(r.db);
    if (!r.ok) { setMsg('pf-lock-msg', errText(r.error), true); return; }
    saveDb(r.db); $('pf-pin-new').value = ''; setMsg('pf-lock-msg', ''); renderPortfolio();
  });
  $('pf-lock-btn').addEventListener('click', () => {
    const r = C.lockPortfolio(state.portfolio);
    if (!r.ok) { setMsg('pf-lock-msg', errText(r.error), true); return; }
    saveDb(r.db); setMsg('pf-lock-msg', ''); renderPortfolio();
  });
  $('pf-unlock-btn').addEventListener('click', async () => {
    const pin = unfa($('pf-pin-unlock').value.trim());
    const r = await C.unlockPortfolio(state.portfolio, pin);
    if (!r.ok) { setMsg('pf-unlock-msg', errText(r.error), true); return; }
    saveDb(r.db); $('pf-pin-unlock').value = ''; setMsg('pf-unlock-msg', ''); renderPortfolio();
  });
  $('pf-export-btn').addEventListener('click', () => {
    try {
      const text = C.serializePortfolioExport(state.portfolio);
      downloadText(`goldyab-portfolio-${new Date().toISOString().slice(0, 10)}.json`, text);
      setMsg('pf-backup-msg', 'خروجی JSON ساخته شد.');
    } catch (e) { setMsg('pf-backup-msg', errText(e.message), true); }
  });
  $('pf-backup-btn').addEventListener('click', async () => {
    const pass = $('pf-backup-pass').value;
    if (pass.length < 4) { setMsg('pf-backup-msg', 'رمز پشتیبان باید حداقل ۴ کاراکتر باشد.', true); return; }
    const r = await C.encryptPortfolioBackup(state.portfolio, pass);
    if (!r.ok) { setMsg('pf-backup-msg', errText(r.error), true); return; }
    downloadText(`goldyab-backup-${new Date().toISOString().slice(0, 10)}.goldyab.json`, r.text);
    setMsg('pf-backup-msg', 'پشتیبان رمزگذاری‌شده ساخته شد.');
  });
  $('pf-restore-btn').addEventListener('click', async () => {
    const file = $('pf-restore-file').files && $('pf-restore-file').files[0];
    if (!file) { setMsg('pf-backup-msg', 'فایل پشتیبان را انتخاب کنید.', true); return; }
    let text;
    try { text = await file.text(); } catch (e) { setMsg('pf-backup-msg', 'خواندن فایل ممکن نشد.', true); return; }
    let parsedJson = null;
    try { parsedJson = JSON.parse(text); } catch (e) { parsedJson = null; }
    let r;
    if (parsedJson && parsedJson.format === C.BACKUP_FORMAT) {
      const pass = $('pf-backup-pass').value;
      if (!pass) { setMsg('pf-backup-msg', 'رمز پشتیبان را وارد کنید.', true); return; }
      r = await C.decryptPortfolioBackup(text, pass);
    } else {
      r = C.parsePortfolioImport(text);
    }
    if (!r.ok) { setMsg('pf-backup-msg', errText(r.error), true); return; }
    if (typeof window.confirm === 'function' && !window.confirm('داده‌های فعلی سبدها با فایل پشتیبان جایگزین شوند؟')) return;
    saveDb(r.db);
    $('pf-restore-file').value = '';
    setMsg('pf-backup-msg', 'بازیابی انجام شد.');
    renderPortfolio();
  });
}

export function initPortfolio() {
  let db = loadPortfolio();
  if (!db.portfolios.length) {
    const r = C.addPortfolio(db, { name: 'سبد اصلی', id: 'main' });
    if (r.ok) db = r.db;
  }
  state.portfolio = db;
  saveDb(db);
  bindEvents();
  syncTypeFields();
  renderPortfolio();
}

export { renderPortfolio };
