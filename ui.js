/* تب‌ها، زیرتب‌های محاسبه، تم/اندازه متن و ویژگی‌های دسترس‌پذیری */
import { $ } from './util.js';
import { storageGet, storageSet } from './storage.js';
import { ICON_MOON, ICON_SUN } from './icons.js';
import { THEME_DEFAULT, FONT_DEFAULT, normalizeThemePref, resolveTheme, nextThemePref,
  normalizeFontPref, CALC_PANES } from './design-core.js';

const THEME_KEY = 'goldyab.theme';
const FONT_KEY = 'goldyab.font';

function systemPrefersLight() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches;
}

export function initIntro() {
  const intro = $('intro');
  if (!intro) return;
  let dismissed = false;
  let removeTimer;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    intro.classList.add('is-leaving');
    clearTimeout(removeTimer);
    removeTimer = setTimeout(() => intro.remove(), 500);
  };
  intro.addEventListener('click', dismiss);
  intro.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault(); dismiss();
  });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  removeTimer = setTimeout(dismiss, reduced ? 1100 : 5550);
}

function initCalcTabs() {
  const box = $('calc-tabs');
  if (!box) return;
  const buttons = [...box.querySelectorAll('[data-calc]')];
  const panes = CALC_PANES.map(pane => ({ key: pane.key, el: $(pane.pageId) }));
  const activate = key => {
    for (const item of panes) {
      if (!item.el) continue;
      const selected = item.key === key;
      item.el.classList.toggle('active', selected);
      item.el.setAttribute('aria-hidden', String(!selected));
    }
    buttons.forEach(btn => {
      const selected = btn.dataset.calc === key;
      btn.classList.toggle('on', selected);
      btn.setAttribute('aria-selected', String(selected));
      btn.tabIndex = selected ? 0 : -1;
    });
  };
  buttons.forEach((btn, idx) => {
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', 'page-' + btn.dataset.calc);
    btn.id = 'calc-tab-' + btn.dataset.calc;
    btn.addEventListener('click', () => activate(btn.dataset.calc));
    btn.addEventListener('keydown', e => {
      let next;
      if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = buttons.length - 1;
      else if (e.key === 'ArrowLeft') next = (idx + 1) % buttons.length;
      else if (e.key === 'ArrowRight') next = (idx - 1 + buttons.length) % buttons.length;
      else return;
      e.preventDefault(); activate(buttons[next].dataset.calc); buttons[next].focus();
    });
  });
  panes.forEach(item => {
    if (!item.el) return;
    item.el.setAttribute('role', 'tabpanel');
    item.el.setAttribute('aria-labelledby', 'calc-tab-' + item.key);
  });
  activate(buttons.find(b => b.classList.contains('on'))?.dataset.calc || 'buy');
}

export function initTabs() {
  const tabNav = document.querySelector('nav.tabs');
  if (!tabNav) return;
  tabNav.setAttribute('role', 'tablist');
  tabNav.setAttribute('aria-label', 'بخش‌های اصلی');
  const tabButtons = [...tabNav.querySelectorAll('button[data-tab]')];
  const activateTab = btn => {
    if (!btn) return;
    tabButtons.forEach(b => {
      const selected = b === btn;
      b.classList.toggle('active', selected);
      b.setAttribute('aria-selected', String(selected));
      b.tabIndex = selected ? 0 : -1;
      const page = $('page-' + b.dataset.tab);
      if (page) page.classList.toggle('active', selected);
    });
    window.scrollTo(0, 0);
  };
  tabButtons.forEach((btn, i) => {
    btn.id = 'tab-' + btn.dataset.tab;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', 'page-' + btn.dataset.tab);
    const page = $('page-' + btn.dataset.tab);
    if (page) {
      page.setAttribute('role', 'tabpanel');
      page.setAttribute('aria-labelledby', btn.id);
    }
    btn.addEventListener('click', () => activateTab(btn));
    btn.addEventListener('keydown', e => {
      let next;
      if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabButtons.length - 1;
      else if (e.key === 'ArrowLeft') next = (i + 1) % tabButtons.length;
      else if (e.key === 'ArrowRight') next = (i - 1 + tabButtons.length) % tabButtons.length;
      else return;
      e.preventDefault(); activateTab(tabButtons[next]); tabButtons[next].focus();
    });
  });
  document.addEventListener('click', e => {
    const goto = e.target.closest('[data-goto]');
    if (!goto) return;
    const target = tabButtons.find(b => b.dataset.tab === goto.dataset.goto);
    if (target) activateTab(target);
  });
  activateTab(tabButtons.find(b => b.classList.contains('active')) || tabButtons[0]);
  initCalcTabs();
}

export function applyTheme(pref, persist = true) {
  const normalized = normalizeThemePref(pref);
  const resolved = resolveTheme(normalized, systemPrefersLight());
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePref = normalized;
  const btn = $('themeBtn');
  if (btn) {
    btn.innerHTML = resolved === 'light' ? ICON_MOON : ICON_SUN;
    btn.setAttribute('aria-label', resolved === 'light' ? 'فعال‌کردن تم تیره' : 'فعال‌کردن تم روشن');
    btn.title = btn.getAttribute('aria-label');
  }
  document.querySelectorAll('#theme-mode [data-theme-mode]').forEach(btn => {
    const on = btn.dataset.themeMode === normalized;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = resolved === 'light' ? '#f6f3ec' : '#0f1115';
  if (persist) storageSet(THEME_KEY, normalized);
}

export function applyFont(pref, persist = true) {
  const normalized = normalizeFontPref(pref);
  document.documentElement.dataset.font = normalized;
  document.querySelectorAll('#font-size [data-font-choice]').forEach(btn => {
    const on = btn.dataset.fontChoice === normalized;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  });
  if (persist) storageSet(FONT_KEY, normalized);
}

export function initTheme() {
  const themeBtn = $('themeBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', () =>
      applyTheme(nextThemePref(document.documentElement.dataset.theme)));
  }
  const themeBox = $('theme-mode');
  if (themeBox) themeBox.addEventListener('click', e => {
    const btn = e.target.closest('[data-theme-mode]');
    if (btn) applyTheme(btn.dataset.themeMode);
  });
  if (typeof matchMedia === 'function') {
    const media = matchMedia('(prefers-color-scheme: light)');
    const onChange = () => {
      const stored = normalizeThemePref(storageGet(THEME_KEY));
      if (stored === 'system') applyTheme('system');
    };
    if (media.addEventListener) media.addEventListener('change', onChange);
    else if (media.addListener) media.addListener(onChange);
  }
  applyTheme(storageGet(THEME_KEY) || THEME_DEFAULT, false);

  const fontBox = $('font-size');
  if (fontBox) fontBox.addEventListener('click', e => {
    const btn = e.target.closest('[data-font-choice]');
    if (btn) applyFont(btn.dataset.fontChoice);
  });
  applyFont(storageGet(FONT_KEY) || FONT_DEFAULT, false);
}
