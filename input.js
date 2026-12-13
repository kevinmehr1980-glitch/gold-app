/* فیلدهای عددی: جداکننده، پیام خطا و خواندن مقدار */
import { $ } from './util.js';
import { fa, fmt, unfa } from './format.js';

// جداکننده سه‌رقمی همه فیلدهای عددی با حفظ اعشار و محل مکان‌نما؛ ورودی نامعتبر خطا می‌گیرد.
export function groupNumericInput(el) {
  const raw = el.value, caret = el.selectionStart;
  const normalized = unfa(raw);
  if (!/^\d*\.?\d*$/.test(normalized)) return;
  const dot = normalized.indexOf('.');
  const integer = dot < 0 ? normalized : normalized.slice(0, dot);
  const fraction = dot < 0 ? null : normalized.slice(dot + 1);
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  const formatted = fa(grouped) + (fraction === null ? '' : '٫' + fa(fraction));
  el.value = formatted;
  if (caret != null) {
    let significantAfterCaret = unfa(raw.slice(caret)).replace(/[^\d.]/g, '').length;
    let pos = formatted.length;
    while (significantAfterCaret > 0 && pos > 0) {
      pos--;
      if (/[\d.]/.test(unfa(formatted[pos]))) significantAfterCaret--;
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
  document.querySelectorAll('.app input[inputmode="decimal"], .app input[inputmode="numeric"]').forEach(el => {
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
    setFieldError(el, required ? 'این درصد را وارد کنید؛ برای صفر، عدد ۰ بنویسید.' : '');
    return required ? null : 0;
  }
  const n = Number(unfa(raw));
  const valid = Number.isFinite(n) && n >= min && n <= max;
  setFieldError(el, valid ? '' : `عددی بین ${fa(fmt(min))} و ${fa(fmt(max))} وارد کنید.`);
  return valid ? n : null;
}
export function setInput(id, value) {
  const el = $(id);
  el.value = String(value);
  if (el.matches('input[inputmode="decimal"], input[inputmode="numeric"]')) groupNumericInput(el);
  setFieldError(el, '');
}
export function showError(el, text) { el.replaceChildren(); el.textContent = text; el.hidden = false; }
