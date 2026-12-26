/* منطق خالص طراحی یکپارچه: تم، اندازه متن و ساختار بخش‌ها — بدون DOM برای تست در Node */
export const THEME_PREFS = Object.freeze(['dark', 'light', 'system']);
export const THEME_DEFAULT = 'dark';
export const FONT_PREFS = Object.freeze(['normal', 'large', 'xlarge']);
export const FONT_DEFAULT = 'normal';

export const NAV_TABS = Object.freeze([
  Object.freeze({ key: 'home', title: 'خانه', hint: 'قیمت لحظه‌ای و نمودار' }),
  Object.freeze({ key: 'market', title: 'بازار', hint: 'مظنه، ارز و سکه‌ها' }),
  Object.freeze({ key: 'calc', title: 'محاسبه', hint: 'خرید، فروش و سکه' }),
  Object.freeze({ key: 'portfolio', title: 'دارایی', hint: 'سبد و تراکنش‌ها' }),
  Object.freeze({ key: 'more', title: 'بیشتر', hint: 'تنظیمات، هشدار و ظاهر' }),
]);

export const CALC_PANES = Object.freeze([
  Object.freeze({ key: 'buy', title: 'خرید', pageId: 'page-buy' }),
  Object.freeze({ key: 'sell', title: 'فروش', pageId: 'page-sell' }),
  Object.freeze({ key: 'coin', title: 'سکه', pageId: 'page-coin' }),
]);

const FONT_FACTORS = Object.freeze({ normal: 1, large: 1.125, xlarge: 1.25 });

export function normalizeThemePref(value) {
  return THEME_PREFS.includes(value) ? value : THEME_DEFAULT;
}

export function resolveTheme(pref, systemLight = false) {
  const norm = normalizeThemePref(pref);
  if (norm === 'system') return systemLight ? 'light' : 'dark';
  return norm;
}

export function nextThemePref(resolvedTheme) {
  return resolvedTheme === 'light' ? 'dark' : 'light';
}

export function normalizeFontPref(value) {
  return FONT_PREFS.includes(value) ? value : FONT_DEFAULT;
}

export function fontScale(pref) {
  return FONT_FACTORS[normalizeFontPref(pref)];
}

export function normalizeNavKey(value) {
  return NAV_TABS.some(tab => tab.key === value) ? value : 'home';
}

export function normalizeCalcKey(value) {
  return CALC_PANES.some(pane => pane.key === value) ? value : 'buy';
}

export function navTitle(key) {
  const tab = NAV_TABS.find(item => item.key === normalizeNavKey(key));
  return tab ? tab.title : '';
}
