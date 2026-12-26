# راهنمای عامل‌های مخزن طلایاب

این فایل برای هر عامل یا توسعه‌دهنده‌ای است که روی مخزن **طلایاب** کار می‌کند. پیش از هر تغییر، `GOLD-PLAN.md`، `docs/progress.md` و مستندات فاز مربوط در `docs/specs/` را بخوانید.

## وضعیت پایه

- نسخه فعلی اپ: `1.0.18` (build `18`)، مطابق `config.js` و `twa/twa-manifest*.json`.
- مبنای این نقشه در `GOLD-PLAN.md` ذکر شده (`6738bd3`) ولی این کامیت در تاریخچه فعلی مخزن موجود نیست؛ HEAD زمان شروع فاز ۰ `b754982` است و در `docs/progress.md` ثبت شده است.
- محصول: PWA فارسی RTL + اپ اندروید TWA (Bubblewrap/Java) روی GitHub Pages.
- دامنه فعلی محصول: **فقط طلای ۱۸ عیار** و بدون عیارهای دیگر؛ حباب فقط در کارت تحلیل «حباب سکه امامی» فاز ۸ نمایش داده می‌شود و در کارت‌های اصلی/سکه نمایش داده نمی‌شود. تغییر این دامنه فقط با درخواست صریح کاربر مجاز است.
- در رابط کاربری، README و محتوای عمومی نام منبع نرخ نوشته نشود؛ در کد فقط از نام‌های فنی موجود استفاده کنید.

## قواعد اجرای فازها (خلاصه GOLD-PLAN)

1. فقط فازی را انجام دهید که کاربر صریحاً خواسته است؛ بعد از پایان یک فاز خودکار وارد فاز بعد نشوید.
2. پیش از کدنویسی، `docs/specs/phase-NN.md` را بنویسید یا به‌روز کنید و سپس پیاده‌سازی و تست کنید.
3. معماری فعلی (ماژول‌های JavaScript، PWA، Android TWA/Java و PHP) را حفظ کنید؛ بازنویسی کامل، تغییرات ظاهری نامرتبط و وابستگی غیرضروری اضافه نکنید.
4. رابط فارسی/RTL، عملکرد آفلاین و سازگاری با داده‌های محلی کاربران قبلی حفظ شود.
5. برای هر تغییر داده، مهاجرت، پشتیبان و بازیابی آزموده‌شده داشته باشید و داده/کلید واقعی را در کد، تست یا لاگ قرار ندهید.
6. بدون درخواست صریح کاربر: push، انتشار، تغییر سرور عملیاتی، حذف داده یا تغییر کلید امضا انجام ندهید. شماره نسخه هدف به‌تنهایی مجوز انتشار نیست.
7. پایان هر فاز را در `docs/progress.md` ثبت کنید: وضعیت، تغییرات، فرمان و نتیجه تست‌ها، کارهای انجام‌نشده، ریسک‌ها و قدم بعدی.

## نکات فنی مهم

- فایل‌های نسخه‌دار: `styles.css?v=30`، `app.js?v=40`، `engine.js?v=11`، `trial.js?v=18`، `trial.html`، `sw.js` (`CACHE='goldyab-v67'`) و `docs/progress.md`.
- `trial.html` باید آینه `index.html` باشد و فقط تفاوت‌های عمدی تریال (CSP، manifest، trial.css، کلاس body و اسکریپت trial.js) را داشته باشد. ژنراتور آن `scripts/mk-trial.mjs` است؛ پس از تغییر `index.html` یا نسخه‌ها `node scripts/mk-trial.mjs` را اجرا و با `node scripts/mk-trial.mjs --check` تأیید کنید.
- `sw.js` باید کلیدهای نسخه‌دار `REQUIRED` و `ASSETS` را هم‌زمان با `index.html` و فایل‌های واقعی به‌روز نگه دارد؛ `repo.test.mjs` این هماهنگی را در CI بررسی می‌کند.
- APK کامل و تریال هر دو یک package ID دارند (`com.kevinmehr.goldyab`) و APK کامل عمومی است؛ این موضوع در ریسک‌های تریال ثبت شده است.
- تست‌های فعلی (۹۹۴ تست، بدون وابستگی npm): `engine.test.js` (۲۱)، `trial-core.test.mjs` (۱۹)، `upgrade.test.mjs` (۱۲)، `repo.test.mjs` (۳۴)، `finance.test.mjs` (۵۲)، `phase3.test.mjs` (۸۵)، `phase4.test.mjs` (۵۲)، `phase5.test.mjs` (۶۵)، `phase6.test.mjs` (۱۰۴)، `phase7.test.mjs` (۱۵۴)، `phase8.test.mjs` (۱۲۰)، `phase9.test.mjs` (۱۵۷) و `phase10.test.mjs` (۱۱۹)؛ CI در `.github/workflows/test.yml` آن‌ها و `scripts/check-release.mjs` را اجرا می‌کند. job `php-api` هم `php -l` روی همه فایل‌های PHP در `server/` و `pure-test.php`/`license-pure-test.php` را اجرا می‌کند. تست مرورگری/اندروید در CI فعلاً وجود ندارد.
- قواعد امنیتی فاز ۴: اعتبارسنجی به‌روزرسانی در `update-core.js` و آینه Java آن در `twa/native/UpdateActivity.java`؛ الزام digest معتبر SHA-256 و allowlist URL/redirect. rate limit API با جدول `api_rate_limits` در `server/api/schema.sql` و `bootstrap.php` (نیازمند استقرار روی هاست)؛ `server/trial.php` هم rate limit/متد/سقف بدنه دارد. ورک‌فلوهای بیلد APK فقط با Secrets امضا/اثر انگشت گواهی کار می‌کنند و هیچ کلید خودکاری نمی‌سازند.
- مجوز/اشتراک فاز ۵: منطق خالص در `license-core.js` (تأیید امضای RSA/SHA-256 توکن `gl1.*`، زمان امضاشده سرور `iat`، سقف `exp` و مهلت آفلاین `iat+graceMs`، دستگاه `sub=sha256(deviceId)`، برگشت ساعت، خروجی داده شخصی). سرور/CLI در `server/license-lib.php`، `license.php` و `license-admin.php`؛ کلید عمومی در `config.js` (`LICENSE_PUBLIC_KEY`) و **کلید خصوصی فقط بیرون از مخزن/روی سرور**؛ هرگز کلید خصوصی یا کد فعال‌سازی واقعی را در کد/تست/لاگ/مستندات قرار ندهید. `trial.html` تنها پوسته دارای قفل مجوز است؛ `index.html` عمداً بدون قفل مجوز است. نسخه‌ها: `trial.js?v=18`، `trial.css?v=2`، کش `goldyab-v67`.
- قواعد تازگی/اعتبارسنجی در `freshness-core.js` (JS)، `server/api/lib/freshness.php` و `server/api/schema.sql` و `twa/native/Freshness.java` آینه‌اند؛ هر تغییر را در همه جا و `phase3.test.mjs` هماهنگ کنید. API نسخه‌دار در `server/api/` است ولی اپ هنوز به آن وصل نشده؛ قطع مسیر قبلی فقط پس از ۱۴ روز مقایسه موازی (`docs/phase-03-parallel-comparison.md`) و تأیید صریح کاربر مجاز است.
- ضرایب موتور در `COEFFICIENT_VERSIONS` تاریخ‌دار هستند؛ برای تغییر ضرایب نسخه جدید با `effectiveFrom` اضافه کنید و نسخه‌های قبلی را دست‌نخورده نگه دارید (`docs/formulas.md`).
- منطق خالص قابل تست در `storage-core.js`، `alerts-core.js`، `format-core.js`، `engine.js`، `portfolio-core.js` و `analytics-core.js` نگه داشته می‌شود؛ منطق DOM/مرورگر در ماژول‌های اصلی بماند. ماشین‌حساب‌های فاز ۶ در `engine.js` (همراه `CALC_ASSUMPTIONS` و خروجی `valid/error`) هستند؛ عدد حباب در کارت‌های اصلی/سکه نمایش داده نمی‌شود و فقط کارت تحلیل «حباب سکه امامی» فاز ۸ آن را نشان می‌دهد.
- فاز ۷ (سبد محلی): منطق خالص در `portfolio-core.js` و رابط در `portfolio.js` (تب «دارایی» در `index.html`، `initPortfolio` در `app.js`، `renderPortfolio` در `render.js`)؛ کلید حافظه `goldyab.portfolio.v1`، فیلد `state.portfolio` و `LS_PORTFOLIO` در `config.js`؛ کاملاً محلی/آفلاین و بدون شبکه. مانده‌ها همیشه از تراکنش‌ها بازسازی می‌شوند؛ خروجی ساده بدون قفل و پشتیبان رمزگذاری‌شده PBKDF2-SHA256 + AES-GCM است؛ قفل PIN داده `localStorage` را رمزنگاری نمی‌کند. همگام‌سازی ابری اختیاری و پیاده‌سازی‌نشده است. هر دو فایل در `MODULES` سرویس‌ورکر هستند.
- فاز ۸ (تحلیل تاریخی): منطق خالص در `analytics-core.js` (تقویم شمسی خالص با تهران `+03:30`، بازه‌ها `24h/3d/7d/all` با لنگر و محدودیت تاریخچه، شکاف داده بیش از ۲ ساعت و قطع خط، آمار/افت، بازده ناخالص/خالص، نقاط معامله و شبیه‌سازی خرید یک‌جا با هزینه‌ها)؛ رابط نمودار در `chart.js` و کارت‌های مقایسه بازده/شبیه‌سازی/حباب در `analytics.js` (همه در `MODULES`). `state.chartRange` و رویدادهای `goldyab:range`/`goldyab:portfolio`/`goldyab:history` هماهنگ‌کننده‌اند. تاریخچه فقط قیمت گرم ۱۸ (حدود ۶ روز، عمدتاً ساعتی) است؛ تاریخچه سکه/ارز/تورم موجود نیست و مقایسه دارایی‌ها/شبیه‌سازی DCA خارج از محدوده است. شکاف/محدودیت تاریخچه باید در رابط و تست‌ها صریح بماند.
- فاز ۹ (هشدارها، سکوت، سابقه، ویجت و پس‌زمینه): منطق خالص در `alerts-core.js` (`v:2` با مهاجرت از `goldyab.alerts.v1` قدیمی؛ چهار نوع قیمت/درصد/حباب/سود؛ `isQuietTime` تهران؛ `evaluateAlerts` با ضدتکرار/کول‌داون ۱۰ دقیقه/کهنگی و سابقه ۵۰تایی) و رابط در `alerts.js` (فیلدهای جدید تنظیمات، سابقه، `syncBackgroundAlerts` payload نسخه ۲). بخش بومی: `AlertSyncActivity`/`PriceAlertJobService`/`GoldWidgetProvider` و XMLهای ویجت در `twa/native/`؛ نصب‌کننده آن‌ها را کپی و receiver را ثبت می‌کند. هشدار درصد ۲۴ ساعته گرم ۱۸ از تاریخچه، حباب از فرمول موتور و سود از سبد فعال محاسبه می‌شود؛ اعلان وب در APK ساکت است تا با اعلان بومی تکرار نشود. تست دستگاه واقعی (شبکه/باتری/Doze/ویجت) باقی است.
- فاز ۱۰ (طراحی یکپارچه، تم و دسترس‌پذیری): منطق خالص در `design-core.js` (تم تیره/روشن/سیستم، اندازه متن عادی/بزرگ/خیلی بزرگ، پنج بخش `home/market/calc/portfolio/more` و زیرتب‌های محاسبه) و رابط در `ui.js`/`render.js`/`input.js`/`styles.css`؛ بخش‌ها با شناسه‌های `page-home`، `page-market`، `page-calc` (زیرتب‌های `page-buy`/`page-sell`/`page-coin`)، `page-portfolio` و `page-more` و نوار پنج‌تبی؛ کلیدهای حافظه `goldyab.theme` و `goldyab.font`؛ وضعیت بارگذاری/خطا/آفلاین در `#net-state`؛ تست‌های `phase10.test.mjs` شامل کنتراست WCAG پالت‌ها. همه شناسه‌های قبلی باید حفظ شوند.
- نوشتن فایل‌های متنی با UTF-8 بدون BOM.
- تغییر urlهای شبکه یا منابع نرخ باید با اعتبارسنجی، پنجره تازگی و رفتار آفلاین موجود سازگار باشد.

## مستندات

- `GOLD-PLAN.md` — نقشه فازها (کپی فایل تحویلی کاربر)
- `docs/progress.md` — گزارش پیشرفت فازها
- `docs/specs/phase-00.md` — مشخصات و معیار پذیرش فاز ۰
- `docs/specs/phase-01.md`، `docs/specs/phase-02.md`، `docs/specs/phase-03.md`، `docs/specs/phase-04.md`، `docs/specs/phase-05.md`، `docs/specs/phase-06.md`، `docs/specs/phase-07.md`، `docs/specs/phase-08.md`، `docs/specs/phase-09.md`، `docs/specs/phase-10.md` — مشخصات فازهای ۱ تا ۱۰
- `server/license-README.md` — راهنمای سرویس/CLI مجوز و اشتراک فاز ۵
- `docs/phase-03-parallel-comparison.md` — روش و وضعیت مقایسه موازی ۱۴ روزه
- `server/api/README.md` — مستندات API نسخه‌دار PHP/MariaDB
- `docs/architecture.md` — قابلیت‌ها، ماژول‌ها و معماری
- `docs/formulas.md` — فرمول‌ها، ضرایب و گرد کردن
- `docs/rates-data-offline.md` — منابع نرخ، داده، ذخیره‌سازی و آفلاین
- `docs/trial-android.md` — تریال، APK، به‌روزرسان و هشدارهای اندروید
- `docs/testing-baseline.md` — تست‌های مبنا، محیط‌ها، سناریوها و خطاهای شناخته‌شده
