/* تب‌ها، تم و ویژگی‌های دسترسی‌پذیری */
import { $ } from './util.js';
import { storageGet, storageSet } from './storage.js';
import { ICON_MOON, ICON_SUN } from './icons.js';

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
  removeTimer = setTimeout(dismiss, reduced ? 1100 : 2550);
}

export function initTabs() {
  const tabNav = document.querySelector('nav.tabs');
  tabNav.setAttribute('role', 'tablist');
  tabNav.setAttribute('aria-label', 'بخش‌های اصلی');
  const tabButtons = [...tabNav.querySelectorAll('button')];
  const activateTab = btn => {
    tabButtons.forEach(b => {
      const selected = b === btn;
      b.classList.toggle('active', selected);
      b.setAttribute('aria-selected', String(selected));
      b.tabIndex = selected ? 0 : -1;
      $('page-' + b.dataset.tab).classList.toggle('active', selected);
    });
    window.scrollTo(0, 0);
  };
  tabButtons.forEach((btn, i) => {
    btn.id = 'tab-' + btn.dataset.tab;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', 'page-' + btn.dataset.tab);
    const page = $('page-' + btn.dataset.tab);
    page.setAttribute('role', 'tabpanel');
    page.setAttribute('aria-labelledby', btn.id);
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
  activateTab(tabButtons.find(b => b.classList.contains('active')) || tabButtons[0]);
}

export function applyTheme(t) {
  document.documentElement.dataset.theme = t === 'light' ? 'light' : 'dark';
  $('themeBtn').innerHTML = t === 'light' ? ICON_MOON : ICON_SUN;
  $('themeBtn').setAttribute('aria-label', t === 'light' ? 'فعال‌کردن تم تیره' : 'فعال‌کردن تم روشن');
  $('themeBtn').title = $('themeBtn').getAttribute('aria-label');
  document.querySelector('meta[name="theme-color"]').content = t === 'light' ? '#f6f3ec' : '#0f1115';
  storageSet('goldyab.theme', t === 'light' ? 'light' : 'dark');
}
export function initTheme() {
  $('themeBtn').addEventListener('click', () =>
    applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));
  applyTheme(storageGet('goldyab.theme') || 'dark');
}
