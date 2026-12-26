/* تست فاز ۱۰: طراحی یکپارچه، پنج بخش اصلی، تم روشن/تاریک/سیستم، اندازه متن، فرم عددی، دسترس‌پذیری و واکنش‌گرایی */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(resolve(ROOT, p), 'utf8').replace(/^\uFEFF/, '');
const coreCode = read('design-core.js');
const D = await import('data:text/javascript;base64,' + Buffer.from(coreCode).toString('base64'));

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (cond || !detail ? '' : ' | ' + detail));
}

// ---------- ۱) منطق خالص تم/فونت/ناوبری ----------
check('design-core has no DOM or network access', !/document\.|window\.|fetch\(|localStorage|XMLHttpRequest/.test(coreCode));
check('theme prefs and default', D.THEME_PREFS.join(',') === 'dark,light,system' && D.THEME_DEFAULT === 'dark');
check('normalizeThemePref keeps valid values', ['dark', 'light', 'system'].every(v => D.normalizeThemePref(v) === v));
check('normalizeThemePref falls back to dark', D.normalizeThemePref('') === 'dark' && D.normalizeThemePref('sepia') === 'dark' &&
  D.normalizeThemePref(null) === 'dark' && D.normalizeThemePref(undefined) === 'dark');
check('resolveTheme direct dark/light', D.resolveTheme('dark', true) === 'dark' && D.resolveTheme('light', false) === 'light');
check('resolveTheme system follows preference', D.resolveTheme('system', true) === 'light' && D.resolveTheme('system', false) === 'dark');
check('resolveTheme invalid falls back to dark', D.resolveTheme('nope', true) === 'dark');
check('nextThemePref toggles resolved theme', D.nextThemePref('light') === 'dark' && D.nextThemePref('dark') === 'light' &&
  D.nextThemePref('other') === 'light');
check('font prefs and default', D.FONT_PREFS.join(',') === 'normal,large,xlarge' && D.FONT_DEFAULT === 'normal');
check('normalizeFontPref keeps valid values', D.FONT_PREFS.every(v => D.normalizeFontPref(v) === v));
check('normalizeFontPref falls back to normal', D.normalizeFontPref('huge') === 'normal' && D.normalizeFontPref(null) === 'normal');
check('fontScale maps normal/large/xlarge', D.fontScale('normal') === 1 && D.fontScale('large') === 1.125 &&
  D.fontScale('xlarge') === 1.25 && D.fontScale('bad') === 1);
check('NAV_TABS has five unified sections in order', D.NAV_TABS.map(t => t.key).join(',') === 'home,market,calc,portfolio,more');
check('NAV_TABS Persian titles', D.NAV_TABS.map(t => t.title).join('|') === 'خانه|بازار|محاسبه|دارایی|بیشتر');
check('every NAV tab has hint and unique key', D.NAV_TABS.every(t => t.hint && t.key) &&
  new Set(D.NAV_TABS.map(t => t.key)).size === D.NAV_TABS.length);
check('CALC_PANES has buy/sell/coin', D.CALC_PANES.map(p => p.key).join(',') === 'buy,sell,coin' &&
  D.CALC_PANES.map(p => p.pageId).join(',') === 'page-buy,page-sell,page-coin');
check('normalizeNavKey accepts only known tabs', D.normalizeNavKey('market') === 'market' &&
  D.normalizeNavKey('rates') === 'home' && D.normalizeNavKey(null) === 'home');
check('normalizeCalcKey accepts only known panes', D.normalizeCalcKey('sell') === 'sell' &&
  D.normalizeCalcKey('nope') === 'buy');
check('navTitle returns Persian title', D.navTitle('portfolio') === 'دارایی' && D.navTitle('bad') === 'خانه');

// ---------- ۲) قرارداد HTML: پنج بخش، زیرتب‌ها، دسترس‌پذیری ----------
const index = read('index.html');
const trialHtml = read('trial.html');
const styles = read('styles.css');
const uiJs = read('ui.js');
const appJs = read('app.js');
const renderJs = read('render.js');
const inputJs = read('input.js');
const liveJs = read('live.js');
const sw = read('sw.js');

for (const id of ['page-home', 'page-market', 'page-calc', 'page-portfolio', 'page-more', 'page-buy', 'page-sell', 'page-coin']) {
  check('index/trial has section: ' + id, index.includes('id="' + id + '"') && trialHtml.includes('id="' + id + '"'));
}
for (const [key, title] of [['home', 'خانه'], ['market', 'بازار'], ['calc', 'محاسبه'], ['portfolio', 'دارایی'], ['more', 'بیشتر']]) {
  const re = new RegExp('data-tab="' + key + '"[^>]*>[\\s\\S]*?</span>' + title + '</button>');
  check('nav tab ' + key + ' present with Persian label', re.test(index) && trialHtml.includes('data-tab="' + key + '"'));
}
const tabButtons = index.match(/data-tab="[a-z]+"/g) || [];
check('nav has exactly five tabs (no old rates/buy/sell/coin/settings tabs)',
  tabButtons.length === 5 && !/data-tab="(rates|buy|sell|coin|settings)"/.test(index));
check('nav has aria-label and button type', /<nav class="tabs" aria-label="بخش‌های اصلی">/.test(index) &&
  (index.match(/data-tab="[a-z]+"/g) || []).length === (index.match(/<button type="button" data-tab=/g) || []).length);
check('calc tabs exist for buy/sell/coin', ['buy', 'sell', 'coin'].every(k => index.includes('data-calc="' + k + '"')) &&
  /id="calc-tabs"[^>]*role="tablist"/.test(index));
check('calc panes are tabpanels', /id="page-buy"[^>]*role="tabpanel"/.test(index) &&
  /id="page-sell"[^>]*role="tabpanel"/.test(index) && /id="page-coin"[^>]*role="tabpanel"/.test(index));
check('skip link and main landmark exist', /<a class="skip-link" href="#main">/.test(index) &&
  /<main class="app" id="main" role="main">/.test(index) && index.includes('</main>'));
check('header theme button has aria-label and type', /<button class="theme-btn" id="themeBtn" type="button"[^>]*aria-label="[^"]+"/.test(index));
check('connectivity/loading live regions exist', /id="net-state" role="status" aria-live="polite"/.test(index) &&
  /id="loading-note" role="status" aria-live="polite"/.test(index));
check('appearance controls exist in more tab', /id="theme-mode"[^>]*role="group"/.test(index) &&
  /id="font-size"[^>]*role="group"/.test(index) &&
  ['system', 'dark', 'light'].every(m => index.includes('data-theme-mode="' + m + '"')) &&
  ['normal', 'large', 'xlarge'].every(f => index.includes('data-font-choice="' + f + '"')));
check('quick actions navigate from home', ['market', 'calc', 'portfolio'].every(k => index.includes('data-goto="' + k + '"')));
check('all previous key ids preserved in index and trial', [
  'hero-price', 'goldChart', 'chart-ranges', 'bubble-result', 'sim-amount', 'yield-compare', 'mithqalCard', 'fxCard',
  'coinRates', 'parsianRates', 'refreshBtn', 'shareBtn', 'b-weight', 'b-budget', 'u-weight', 'x-old-weight',
  's-weight', 'm-weight', 'c-type', 'c-price', 'c-count', 'pf-list', 'pf-add-tx', 'pf-export-btn', 'set-mode',
  'set-geram18', 'set-coins', 'al-gold-hi', 'al-bubble-hi', 'al-quiet-enabled', 'alertBtn', 'alert-history',
  'saveBtn', 'resetBtn', 'app-version', 'update-check', 'themeBtn', 'intro'
].every(id => index.includes('id="' + id + '"') && trialHtml.includes('id="' + id + '"')));
check('reset button label unchanged', index.includes('id="resetBtn">مقادیر پیش‌فرض</button>'));
check('all existing ids are unique in index', (() => {
  const ids = [...index.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  return new Set(ids).size === ids.length;
})());
check('home/market/more use responsive grid class', /class="tab-page tab-grid[^"]*" id="page-home"/.test(index) &&
  /class="tab-page tab-grid" id="page-market"/.test(index) && /class="tab-page tab-grid" id="page-more"/.test(index));

// ---------- ۳) CSS: تم، فونت، واکنش‌گرایی، کنتراست ----------
check('light and dark theme palettes defined', /\[data-theme="light"\]\s*\{/.test(styles) && /:root\s*\{[\s\S]*--bg:/.test(styles) &&
  styles.includes('color-scheme: light') && styles.includes('color-scheme: dark'));
check('font scale attributes styled', /html\[data-font="large"\]\s*\{\s*font-size:\s*18px/.test(styles) &&
  /html\[data-font="xlarge"\]\s*\{\s*font-size:\s*20px/.test(styles));
check('rem based typography and root size', /html\s*\{\s*font-size:\s*16px/.test(styles) && /font-size:\s*[\d.]+rem/.test(styles));
check('small mobile breakpoint exists', /@media \(max-width: 360px\)/.test(styles) && styles.includes('.row2, .row3 { grid-template-columns: 1fr;'));
check('tablet breakpoint exists', /@media \(min-width: 760px\)/.test(styles) && styles.includes('grid-template-columns: repeat(2, minmax(0, 1fr))'));
check('reduced motion respected', styles.includes('@media (prefers-reduced-motion: reduce)'));
check('touch targets at least 44px', /min-height:\s*44px/.test(styles) && styles.includes('min-width: 44px'));
check('focus-visible and skip-link styles exist', styles.includes(':focus-visible') && styles.includes('.skip-link') && styles.includes('.skip-link:focus'));
check('state banners and loading note styled', styles.includes('.state-banner') && styles.includes('.state-banner.err') &&
  styles.includes('.state-banner.warn') && styles.includes('.state-banner.loading') && styles.includes('body.loading .loading-note'));
check('grid helpers and quick actions styled', styles.includes('.tab-grid.active') && styles.includes('.tab-grid .span-2') &&
  styles.includes('.quick-actions') && styles.includes('.quick-btn'));
check('long results wrap safely and use tabular numbers', styles.includes('overflow-wrap: anywhere') && styles.includes('tabular-nums'));
check('horizontal overflow prevented', styles.includes('overflow-x: hidden') && styles.includes('minmax(0, 1fr)'));

// محاسبه کنتراست WCAG برای جفت‌های اصلی هر تم (حداقل AA متن: ۴٫۵)
function parsePalette(block) {
  const out = {};
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]] = m[2];
  return out;
}
const darkBlock = /:root\s*\{([\s\S]*?)\}/.exec(styles)?.[1] || '';
const lightBlock = /\[data-theme="light"\]\s*\{([\s\S]*?)\}/.exec(styles)?.[1] || '';
const darkP = parsePalette(darkBlock), lightP = parsePalette(lightBlock);
function luminance(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
for (const [name, p] of [['dark', darkP], ['light', lightP]]) {
  check(name + ' palette has required colors', ['bg', 'card', 'card2', 'text', 'muted', 'gold', 'green', 'red', 'border'].every(k => /^#[0-9a-fA-F]{6}$/.test(p[k] || '')),
    JSON.stringify(p));
  for (const bg of ['bg', 'card', 'card2']) {
    for (const fg of ['text', 'muted', 'gold']) {
      const r = contrast(p[fg], p[bg]);
      check(`${name} ${fg} on ${bg} contrast >= 4.5`, r >= 4.5, r.toFixed(2));
    }
  }
  check(name + ' green on card contrast >= 4.5', contrast(p.green, p.card) >= 4.5, contrast(p.green, p.card).toFixed(2));
  check(name + ' red on card contrast >= 4.5', contrast(p.red, p.card) >= 4.5, contrast(p.red, p.card).toFixed(2));
}

// ---------- ۴) ui.js: ناوبری، زیرتب‌ها، تم و فونت ----------
check('ui.js imports design-core helpers', uiJs.includes("from './design-core.js'") &&
  ['normalizeThemePref', 'resolveTheme', 'nextThemePref', 'normalizeFontPref', 'CALC_PANES'].every(fn => uiJs.includes(fn)));
check('ui.js wires tab roles and keyboard navigation', ['tablist', 'aria-selected', 'aria-controls', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].every(t => uiJs.includes(t)));
check('ui.js supports data-goto quick actions', uiJs.includes('data-goto') && uiJs.includes('activateTab'));
check('ui.js initializes calc sub-tabs', uiJs.includes('initCalcTabs') && uiJs.includes('data-calc') && uiJs.includes('aria-hidden'));
check('ui.js theme persists and updates meta/aria', uiJs.includes("THEME_KEY = 'goldyab.theme'") &&
  uiJs.includes('dataset.themePref') && uiJs.includes('theme-color') && uiJs.includes('aria-label') &&
  uiJs.includes('prefers-color-scheme: light') && uiJs.includes("addEventListener('change'"));
check('ui.js font persists and sets data-font', uiJs.includes("FONT_KEY = 'goldyab.font'") &&
  uiJs.includes('dataset.font') && uiJs.includes('data-font-choice') && uiJs.includes('aria-pressed'));
check('ui.js no inline style handlers', !/\son[a-z]+\s*=/.test(uiJs) && !/style\./.test(uiJs));

// ---------- ۵) input.js: فرم عددی ----------
check('input.js normalizes Persian/Arabic digits and separators', inputJs.includes('٫') && inputJs.includes('٬') &&
  inputJs.includes('replace(/^0+(?=\\d)/') && inputJs.includes('setSelectionRange'));
check('input.js keeps invalid input untouched and excludes PIN password fields', inputJs.includes('if (!/^\\d*\\.?\\d*$/.test(ascii)) return;') &&
  appJs.includes('input[inputmode="numeric"]:not([type="password"])') && inputJs.includes('input[inputmode="numeric"]:not([type="password"])') &&
  read('portfolio.js').includes("unfa($('pf-pin-new').value.trim())") && read('portfolio.js').includes("unfa($('pf-pin-unlock').value.trim())"));
check('input.js preserves aria error contract', inputJs.includes('setFieldError') && inputJs.includes('aria-invalid') &&
  inputJs.includes('aria-errormessage') && inputJs.includes("role', 'alert'"));
check('input.js handles empty input as empty string', inputJs.includes("if (!ascii) { el.value = ''; return; }"));

// ---------- ۶) render/live: بارگذاری، آفلاین، خطا ----------
check('render.js exports renderConnectivity with loading/offline/error states',
  renderJs.includes('export function renderConnectivity') && renderJs.includes("'net-state'") &&
  renderJs.includes('navigator.onLine === false') && renderJs.includes('در حال دریافت نرخ‌ها') &&
  renderJs.includes('LIVE_ERROR_NETWORK') && renderJs.includes('LIVE_ERROR_INVALID') && renderJs.includes('LIVE_ERROR_STORAGE'));
check('renderStatus triggers renderConnectivity and aria-busy', renderJs.includes('renderConnectivity()') &&
  renderJs.includes("setAttribute('aria-busy'"));
check('live.js keeps offline/online status and loading cleanup', liveJs.includes("addEventListener('offline'") &&
  liveJs.includes("addEventListener('online'") && liveJs.includes("classList.remove('loading')") &&
  liveJs.includes('renderStatus()'));
check('ui.js updates document theme-color meta and theme button label', uiJs.includes("querySelector('meta[name=\"theme-color\"]')") &&
  uiJs.includes('فعال‌کردن تم روشن') && uiJs.includes('فعال‌کردن تم تیره'));

// ---------- ۷) نسخه‌ها، کش، trial و CI ----------
for (const [name, text, token] of [
  ['index styles v30', index, 'styles.css?v=30'], ['trial styles v30', trialHtml, 'styles.css?v=30'],
  ['index app v40', index, 'app.js?v=40'], ['trial script v18', trialHtml, 'trial.js?v=18'],
  ['trial.js imports app v40', read('trial.js'), "import('./app.js?v=40')"],
  ['sw cache v67', sw, "const CACHE = 'goldyab-v67'"], ['sw app v40', sw, './app.js?v=40'],
  ['sw styles v30', sw, './styles.css?v=30'], ['sw trial v18', sw, './trial.js?v=18'],
  ['sw design-core', sw, './design-core.js'], ['mk-trial v18', read('scripts/mk-trial.mjs'), "TRIAL_JS_VERSION = '18'"],
]) check('version pointer ' + name, text.includes(token));
check('sw design-core is in MODULES not TRIAL', /const MODULES = \[[^\]]*'\.\/design-core\.js'/.test(sw) &&
  !/const TRIAL = \[[^\]]*'\.\/design-core\.js'/.test(sw));
check('CI runs phase10 tests', read('.github/workflows/test.yml').includes('phase10.test.mjs'));
check('repo.test lists phase10', read('repo.test.mjs').includes('phase10.test.mjs'));
check('phase 10 spec exists', existsSync(resolve(ROOT, 'docs/specs/phase-10.md')));
check('docs mention phase 10', ['docs/architecture.md', 'docs/testing-baseline.md', 'docs/progress.md', 'README.md', 'AGENTS.md']
  .every(f => /فاز ۱۰|phase 10|Phase 10|phase-10|phase10/.test(read(f))));
check('architecture docs mention design-core.js and new navigation', read('docs/architecture.md').includes('design-core.js') &&
  read('docs/architecture.md').includes('page-home'));
check('progress records phase 10 tests and status', /phase10\.test\.mjs/.test(read('docs/progress.md')));

// ---------- ۸) پولیش کارت نمودار (بازه واقعی) و کارت مقایسه بازده ----------
const analyticsJs = read('analytics.js');
const chartJs = read('chart.js');
check('yield compare uses a clear 3-column table with signed percentages', analyticsJs.includes('class="yield-table"') &&
  analyticsJs.includes('scope="col">بازه</th>') && analyticsJs.includes('scope="col">ناخالص</th>') &&
  analyticsJs.includes('scope="col">خالص</th>') && analyticsJs.includes('function pctSigned') &&
  analyticsJs.includes('pctSigned(r.grossPct)') && analyticsJs.includes('pctSigned(r.netPct)') &&
  analyticsJs.includes('dir="ltr"'));
check('yield compare marks limited ranges once and explains with footnote', analyticsJs.includes('yield-limited') &&
  analyticsJs.includes('yield-mark') && analyticsJs.includes('بازه‌های ستاره‌دار فقط تا سقف تاریخچه موجود') &&
  !analyticsJs.includes(' · محدود به تاریخچه') && !analyticsJs.includes('limited.availableFrom'));
check('chart stats use structured stat tiles instead of cramped result lines', chartJs.includes('class="stats-panel"') &&
  chartJs.includes('class="stats-range-row"') && chartJs.includes('class="stats-tiles"') &&
  chartJs.includes('class="stat-tile stat-wide"') && chartJs.includes('class="stat-sub"') &&
  chartJs.includes('class="stats-empty"'));
check('chart header shows selected range label and stats show actual range', chartJs.includes('const rangeLabel = A.getRange(rangeKey).label') &&
  chartJs.includes('days.textContent = rangeLabel') && chartJs.includes('stats-range-label">بازه واقعی'));
check('polish styles present for yield table and stat tiles', styles.includes('.yield-table') &&
  styles.includes('.yield-table td.yield-val') && styles.includes('.stats-panel') &&
  styles.includes('.stats-tiles') && styles.includes('.stat-tile.stat-wide') &&
  styles.includes('grid-template-columns: repeat(3, minmax(0, 1fr))'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
