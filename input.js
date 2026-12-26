/* فیلدهای عددی: جداکننده، پیام خطا و خواندن مقدار */
import { $ } from './util.js';
import { fa, fmt, unfa } from './format.js';

// جداکننده سه‌رقمی همه فیلدهای عددی با حفظ اعشار (٫ یا .) و محل مکان‌نما؛ ورودی نامعتبر دست‌نخورده می‌ماند.
export function groupNumericInput(el) {
  const raw = String(el.value), caret = el.selectionStart;
  const ascii = raw
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/٫/g, '.')
    .replace(/[,،٬\s%٪]/g, '');
  if (!ascii) { el.value = ''; return; }
  if (!/^\d*\.?\d*$/.test(ascii)) return;
  const dot = ascii.indexOf('.');
  const integerRaw = dot < 0 ? ascii : ascii.slice(0, dot);
  const fraction = dot < 0 ? null : ascii.slice(dot + 1);
  const integer = integerRaw.replace(/^0+(?=\d)/, '') || '0';
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  const formatted = fa(grouped) + (fraction === null ? '' : '٫' + fa(fraction));
  el.value = formatted;
  if (caret != null && typeof el.setSelectionRange === 'function') {
    const tail = raw.slice(caret)
      .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/٫/g, '.')
      .replace(/[,،٬\s%٪]/g, '');
    let significantAfterCaret = tail.replace(/[^\d.]/g, '').length;
    let pos = formatted.length;
    while (significantAfterCaret > 0 && pos > 0) {
      pos--;
      const ch = formatted[pos];
      if (/[۰-۹0-9]/.test(ch) || ch === '٫') significantAfterCaret--;
    }
    // مکان‌نما قبل از جداکننده بماند تا Backspace خود رقم را حذف کند، نه فقط «٬» را.
    if (formatted[pos - 1] === '٬') pos--;
    el.setSelectionRange(pos, pos);
  }
}
export function setFieldError(el, message) {
  const error = el.id ? $(el.id + '-error') : null;
  const invalid = !!message;
  el.setAttribute('aria-invalid', String(invalid));
  if (invalid && error) el.setAttribute('aria-errormessage', error.id);
  else el.removeAttribute('aria-errormessage');
  if (error) {
    error.textContent = message;
    error.hidden = !invalid;
    if (invalid) error.setAttribute('role', 'alert');
    else error.removeAttribute('role');
  }
}
// پیام خطا کنار خود فیلد و از طریق accessibility tree به ورودی متصل می‌شود.
export function initFieldErrors() {
  document.querySelectorAll('.app input[inputmode="decimal"]:not([type="password"]), .app input[inputmode="numeric"]:not([type="password"])').forEach(el => {
    if (!el.id) return;
    let error = $(el.id + '-error');
    if (!error) {
      error = document.createElement('small');
      error.id = el.id + '-error'; error.className = 'field-error'; error.hidden = true;
      el.insertAdjacentElement('afterend', error);
    }
    el.setAttribute('aria-describedby', error.id);
  });
}
export function readNumber(id, min = 0, max = 1e15, required = false) {
  const el = $(id), raw = el.value.trim();
  if (!raw) {
    setFieldError(el, required ? 'این درصد را وارد کنید. اگر صفر است، ۰ بنویسید.' : '');
    return required ? null : 0;
  }
  const n = Number(unfa(raw));
  const valid = Number.isFinite(n) && n >= min && n <= max;
  setFieldError(el, valid ? '' : `عددی بین ${fa(fmt(min))} تا ${fa(fmt(max))} وارد کنید.`);
  return valid ? n : null;
}
export function setInput(id, value) {
  const el = $(id);
  el.value = String(value);
  if (el.matches('input[inputmode="decimal"]:not([type="password"]), input[inputmode="numeric"]:not([type="password"])')) groupNumericInput(el);
  setFieldError(el, '');
}
export function showError(el, text) { el.replaceChildren(); el.textContent = text; el.hidden = false; }
