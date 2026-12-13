/* ابزارهای عمومی بدون وابستگی به وضعیت اپ */
export const $ = id => document.getElementById(id);

export function validNumber(v, min, max) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
}
export function validTime(v) {
  return Number.isFinite(v) && v > Date.UTC(2020, 0, 1) && v < Date.now() + 86400000 ? v : null;
}
export function cloneData(value) {
  return typeof structuredClone === 'function'
    ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}
