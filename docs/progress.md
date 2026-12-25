# پیشرفت فازهای GOLD-PLAN

## وضعیت کلی

- مبنای نقشه: نسخه `1.0.18` (build 18)
- HEAD مخزن در شروع فاز ۰: `b754982` — کامیت ارجاعی نقشه `6738bd3` در تاریخچه فعلی یافت نشد.
- قاعده: فقط فاز درخواستی انجام می‌شود؛ انتشار/push بدون درخواست صریح انجام نمی‌شود.
- فازهای ۰ تا ۲ با کامیت `d6fd47b` روی `main` push و روی GitHub Pages بررسی شدند (`app.js?v=31`، `engine.js?v=10`، کش `goldyab-v56`).
- تغییرات فاز ۳ به‌صورت محلی هستند و هنوز push/منتشر نشده‌اند.

## فاز ۰ — پایه‌گذاری و مستندسازی نسخه 1.0.18

**وضعیت:** انجام‌شده — تأیید کاربر برای ادامه فازها دریافت شد

### تغییرات
- کپی `GOLD-PLAN.md` در ریشه مخزن، افزودن `AGENTS.md` و مستندات پایه در `docs/`:
  `specs/phase-00.md`، `architecture.md`، `formulas.md`، `rates-data-offline.md`، `trial-android.md`، `testing-baseline.md`
- هیچ تغییر کدی در اپ، workflow، داده یا APK انجام نشد.

### فرمان‌ها و نتیجه تست‌ها
```bash
node engine.test.js       # 21 passed, 0 failed
node trial-core.test.mjs  # 19 passed, 0 failed
```

### کارهای انجام‌نشده
- ندارد.

---

## فاز ۱ — تثبیت، جداسازی تدریجی و CI

**وضعیت:** انجام‌شده

### تغییرات
- افزودن `docs/specs/phase-01.md`
- جداسازی منطق خالص ذخیره‌سازی به `storage-core.js` (`normalizeSettings`، `normalizeLive`) و استفاده `storage.js` از آن با حفظ کامل خروجی/مهاجرت قبلی
- جداسازی منطق خالص هشدارها به `alerts-core.js` (`emptyAlerts`، `normalizeAlertsData`) و استفاده `alerts.js` از آن
- انتقال ژنراتور `trial.html` از پوشه موقت به `scripts/mk-trial.mjs` با پشتیبانی `--check` و خروجی یکسان با فایل موجود
- رفع ناهماهنگی `sw.js` (`styles.css?v=24` در `REQUIRED` به `v25` هماهنگ شد) و افزودن `storage-core.js`/`alerts-core.js` به کش
- افزودن `upgrade.test.mjs` (۱۲ تست) برای سازگاری تنظیمات قدیمی/جدید، نرخ ذخیره‌شده و هشدارهای نسخه قبلی
- افزودن `repo.test.mjs` (۱۹ تست در فاز ۱؛ ۲۰ تست بعد از فاز ۲) برای هماهنگی نسخه‌ها/کش/TWA/تریال/CI
- افزودن `.github/workflows/test.yml` برای اجرای تست‌ها روی push/pull_request/dispatch با Node 20
- به‌روزرسانی هماهنگ نسخه‌ها: `app.js?v=30`، `trial.js?v=7`، کش `goldyab-v55` و بازتولید `trial.html`

### فرمان‌ها و نتیجه تست‌ها
```bash
node scripts/mk-trial.mjs --check  # trial.html is in sync
node engine.test.js                # 21 passed, 0 failed
node trial-core.test.mjs           # 19 passed, 0 failed
node upgrade.test.mjs              # 12 passed, 0 failed
node repo.test.mjs                 # 19 passed, 0 failed
```

### کارهای انجام‌نشده
- push/انتشار (طبق قاعده نیازمند درخواست صریح)
- تغییر نسخه/بیلد APK عمداً انجام نشد (نسخه محصول `1.0.18` / build 18 حفظ شد)

---

## فاز ۲ — واحد پول، دقت/گرد کردن و ضرایب تاریخ‌دار

**وضعیت:** انجام‌شده

### تغییرات
- افزودن `docs/specs/phase-02.md`
- تعریف `MONEY` (واحد پایه تومان، هر تومان = ۱۰ ریال) و توابع `rialToToman`، `tomanToRial`، `convertMoney`
- تعریف `ROUNDING` (گام نمایشی مبالغ خرید/فروش = ۱۰۰۰ تومان، دقت وزن = ۴ رقم اعشار) و توابع `roundTo`، `roundMoneyDisplay`، `roundWeight`
- افزودن تبدیل عیار داخلی (`karatToPurity`، `purityToKarat`، `priceForKarat`) بدون تغییر UI که همچنان فقط ۱۸ عیار است
- تاریخ‌دار کردن ضرایب در `engine.js`:
  - `COEFFICIENT_VERSIONS` با نسخه پایه `v1` و `effectiveFrom = 2020-01-01 UTC`
  - `coefficientsAt(ms, versions?)`
  - پذیرش `at`/`versions`/`coeff` اختیاری در `ratesFromMazaneh`، `convertUnits`، `coinDeal` با حفظ کامل امضای قبلی
  - `CONST`/`COINS`/`PARSIAN` فعلی از آخرین نسخه ساخته می‌شوند (سازگاری کامل با کد فعلی و تست‌های قبلی)
- جدا کردن `fa`/`unfa` به `format-core.js` و استفاده در `format.js` (بدون تغییر رفتار)
- استفاده `render.js` از `E.roundMoneyDisplay` برای گرد کردن نمایشی مبالغ خرید/فروش
- افزودن `finance.test.mjs` (۵۲ تست) شامل نمونه‌های مستقل خرید/فروش/بودجه، مرزها، گرد کردن، ریال/تومان، ارقام فارسی/عربی، تبدیل عیار، ضرایب تاریخ‌دار و سکه/پارسیان
- افزودن `format-core.js` به کش و اجرای `finance.test.mjs` در CI و `repo.test.mjs`
- به‌روزرسانی هماهنگ نسخه‌ها: `engine.js?v=10`، `app.js?v=31`، `trial.js?v=8`، کش `goldyab-v56`، بازتولید `trial.html`
- به‌روزرسانی `docs/formulas.md`، `docs/architecture.md`، `docs/rates-data-offline.md`، `docs/trial-android.md`، `docs/testing-baseline.md` و `README.md`

### فرمان‌ها و نتیجه تست‌ها
```bash
node scripts/mk-trial.mjs --check  # trial.html is in sync
node engine.test.js                # 21 passed, 0 failed
node trial-core.test.mjs           # 19 passed, 0 failed
node upgrade.test.mjs              # 12 passed, 0 failed
node repo.test.mjs                 # 20 passed, 0 failed
node finance.test.mjs              # 52 passed, 0 failed
```
جمع: **۱۲۴ تست پاس** (بدون هیچ وابستگی npm).

### فرمول‌های تأییدنشده (نیازمند تأیید کسب‌وکار در فازهای بعد)
- خلوص ۰٫۷۵ و وزن «سوت ÷ ۱۰۰۰» برای سکه پارسیان
- وزن/خلوص سکه‌های بانک مرکزی
- مبنای سود فروشنده روی (طلا + اجرت) و مالیات روی (اجرت + سود)
- گام گرد کردن نمایشی ۱۰۰۰ تومان برای خرید/فروش
- `effectiveFrom` نسخه `v1` فقط مبنای فنی نسخه‌گذاری است

### کارهای انجام‌نشده در فاز ۲
- انتخاب واحد ریال/تومان یا عیار دیگر در UI (طبق دامنه فعلی محصول، UI فقط ۱۸ عیار و تومان است)
- push/انتشار (نیازمند درخواست صریح)

---

## فاز ۳ — API نسخه‌دار PHP/MariaDB، تاریخچه و یکسان‌سازی تازگی (نسخه 1.3)

**وضعیت:** بخش کدنویسی و تست‌های محلی انجام شد — **در انتظار تأیید** برای موارد وابسته به PHP/MariaDB واقعی، استقرار سرور و ۱۴ روز مقایسه موازی

### پیش‌نیازها/مانع‌ها
- در محیط محلی PHP، MariaDB و Docker موجود نیست؛ `php -l` محلی و تست `pure-test.php` محلی اجرا نشد (job `php-api` در CI پس از push و اجرای سرور PHP این را پوشش می‌دهد).
- DNS/SSL عمومی تأیید شد: رکورد `A goldyab → 51.68.102.9` در Cloudflare (DNS-only) موجود است و `https://goldyab.amin.ovh/api/v1/health.php` با گواهی معتبر `200` می‌دهد.
- cron جداگانه `ingest.php` در DirectAdmin ثبت شد (هر ۱۰ دقیقه در دقیقه‌های `2,12,22,32,42,52`، دریافت `raw.githubusercontent.com` و اجرای CLI با خروجی به `/dev/null`).
- داده واقعی API برای مقایسه ۱۴ روزه وجود دارد و اولین روز سالم ثبت شد: **۱ روز** از ۱۴ روز پیوسته در `docs/phase-03-comparison-log.jsonl` (۱۷/۱۷ دارایی موفق)؛ هیچ داده/نتیجه ساختگی ثبت نشده و مسیر داده فعلی اپ قطع نشده است.

### تغییرات
- افزودن `docs/specs/phase-03.md` و `docs/phase-03-parallel-comparison.md`
- سرویس API نسخه‌دار در `server/api/`:
  - `schema.sql`: جداول MariaDB برای `rate_sources`، `assets`، `rates`، `rate_history`، `ingest_runs`، `market_holidays`، `market_status` + seed منابع و ۱۷ دارایی با واحد تومان و بازه مجاز
  - `lib/freshness.php`: ثابت‌های تازگی (۱۲ ساعت پذیرش، ۶۰ دقیقه هشدار، ۱۰ دقیقه آینده‌مجاز)، بازه‌های ۱۷ دارایی، تبدیل زمان ISO/ms
  - `lib/bootstrap.php`: PDO با env، CORS محدود به origin اپ، پاسخ JSON، کش `Cache-Control`/`ETag`/`304`، خطای امن، محافظ CLI/توکن
  - `lib/market.php`: وضعیت تعطیلی تهران/جمعه/تعطیلات/بستن دستی
  - `lib/ingest-lib.php`: آداپتور فرمت فعلی `rates.json` و فرمت canonical، اعتبارسنجی مقدار/واحد/زمان/منبع، رد نرخ نامعتبر/کهنه/قدیمی‌تر بدون دست‌زدن به مقدار قبلی، ثبت `prev_value` برای اختلاف، تاریخچه ساعتی و `ingest_runs`
  - `migrate.php`، `ingest.php`، `market.php` (CLI مدیریت تعطیلات/بستن بازار)
  - `v1/rates.php`، `v1/history.php`، `v1/health.php`
  - `README.md` استقرار، envها، API، ingest، امنیت؛ `.htaccess` مسدودسازی `lib/` و `tests/`
  - `tests/pure-test.php` تست‌های خالص PHP بدون DB (در انتظار اجرا روی محیط دارای PHP/CI)
- یکسان‌سازی تازگی/اعتبارسنجی:
  - `freshness-core.js` (ثابت‌ها، `RANGES`، `isAcceptableTime`، `isAlertFresh`، `shouldReplaceLive`، `isAlertPriceFresh`)
  - `config.js` تغذیه از `freshness-core.js` + پیام `LIVE_ERROR_OLDER`
  - `net.js` اعتبارسنجی/تازگی منبع اصلی و پشتیبان‌ها با قواعد مشترک و رد زمان‌های کهنه/آینده‌دار
  - `live.js` رد جایگزینی نرخ فعلی با نرخ قدیمی‌تر
  - `alerts.js` بررسی هشدار فقط با نرخ معتبر و تازه‌تر از ۶۰ دقیقه (نرخ کهنه هشدار نمی‌سازد و `fired` را پاک نمی‌کند)
  - `twa/native/Freshness.java` و به‌روزرسانی `PriceAlertJobService.java`: خواندن منبع اصلی `data/rates.json`، سپس پشتیبان‌ها با همان قواعد/بازه‌ها و هشدار فقط با نرخ تازه؛ **APK 1.0.18 فعلی بازسازی نشده** و این تغییر فقط در کد مخزن است
- ابزار مقایسه موازی:
  - `scripts/compare-rates-core.mjs` و `scripts/compare-rates.mjs` (مقایسه ۱۷ دارایی، تلورانس، اختلاف زمان/منبع/واحد، JSONL و `--summary` برای روزهای پیوسته)
  - سند `docs/phase-03-parallel-comparison.md` با تعریف روز سالم و شرط ۱۴ روز پیوسته و وضعیت ۰ روز
- تست جدید `phase3.test.mjs` (۸۵ تست) شامل تازگی/اعتبارسنجی، هشدار نرخ کهنه، مقایسه موازی با داده ساختگی، هماهنگی ثابت‌ها/بازه‌ها بین JS/PHP/Java/schema و بررسی contract/security فایل‌های PHP
- پشتیبانی استقرار DirectAdmin: بارگذاری خودکار فایل تنظیمات بیرون از `public_html` (`goldyab-api-config.php`)، `GOLDYAB_CONFIG_FILE`، نمونه `server/api/config.example.php` و راهنمای مراحل در `server/api/README.md` (شامل نکته DNS روی Cloudflare)
- به‌روزرسانی CI: اجرای `phase3.test.mjs` و job جداگانه `php-api` برای `php -l` و `pure-test.php` (نیازمند push برای اجرا/تأیید)
- نسخه‌ها: `app.js?v=32`، `trial.js?v=9`، کش `goldyab-v57`، افزودن `freshness-core.js` به `MODULES`، بازتولید `trial.html`؛ `engine.js?v=10` و `styles.css?v=25` بدون تغییر
- به‌روزرسانی مستندات `docs/architecture.md`، `docs/rates-data-offline.md`، `docs/trial-android.md`، `docs/testing-baseline.md`، `AGENTS.md` و `README.md`

### فرمان‌ها و نتیجه تست‌ها (محلی، Node)
```bash
node scripts/mk-trial.mjs --check  # trial.html is in sync
node engine.test.js                # 21 passed, 0 failed
node trial-core.test.mjs           # 19 passed, 0 failed
node upgrade.test.mjs              # 12 passed, 0 failed
node repo.test.mjs                 # 25 passed, 0 failed
node finance.test.mjs              # 52 passed, 0 failed
node phase3.test.mjs               # 85 passed, 0 failed
```
جمع: **۲۱۴ تست Node پاس**. تست PHP محلی اجرا نشد (PHP نصب نیست)؛ `php -l` و `php server/api/tests/pure-test.php` در CI پس از push یا روی سرور دارای PHP باید اجرا شوند.

### استقرار واقعی فاز ۳ (DirectAdmin — ۲۵ دسامبر ۲۰۲۶)
- ساب‌دامین `goldyab.amin.ovh` در DirectAdmin ساخته شد (docroot `/domains/goldyab.amin.ovh/public_html`).
- دیتابیس `goldyab_db` با کاربر جداگانه `goldyab_db` ساخته شد؛ `schema.sql` در phpMyAdmin وارد شد و ۱۰کوئری با موفقیت اجرا و جداول/seedها ساخته شدند (این جایگزین اجرای CLI `migrate.php` بود).
- فایل‌های `server/api/` در `public_html/api/` مستقر شدند و فایل تنظیمات بیرون از `public_html` در `/home/USER/domains/goldyab.amin.ovh/goldyab-api-config.php` قرار گرفت (رمز/توکن فقط در سرور؛ در مخزن نیست).
- تست از طریق IP مبدأ با هدر `Host: goldyab.amin.ovh`:
  - `/api/v1/health.php` → `200` و `{"ok":true,"apiVersion":"v1","db":"ok"}`
  - `POST /api/ingest.php` با توکن و `data/rates.json` واقعی → `status=ok`، ۱۷ دارایی پذیرفته و ۰ رد
  - `/api/v1/rates.php` → `gold18=24862643` و `coin_emami=253000000` با `sourceTime` مطابق `fetchedAt` و CORS برای origin اپ
  - `/api/v1/history.php?symbol=gold18&hours=24` → یک نقطه تاریخچه
  - `/api/lib/bootstrap.php` و `/api/tests/pure-test.php` → `403` (مسدودسازی صحیح)
- رکورد Cloudflare `A goldyab → 51.68.102.9` (DNS-only) موجود بود/تأیید شد و `https://goldyab.amin.ovh/api/v1/health.php` با گواهی معتبر `200` می‌دهد.
- cron جداگانه `ingest.php` در DirectAdmin ساخته شد: دقیقه‌های `2,12,22,32,42,52`، دریافت `https://raw.githubusercontent.com/kevinmehr1980-glitch/gold-app/main/data/rates.json` و اجرای CLI با خروجی به `/dev/null`.
- اولین رکورد مقایسه موازی با `compare-rates.mjs` ثبت شد: `docs/phase-03-comparison-log.jsonl`، ۱۷/۱۷ دارایی موفق، ۱ روز سالم (۲۰۲۶-۱۲-۲۵)؛ خلاصه `--summary`: `healthyDays=1`, `consecutiveHealthyDays=1`, `ready=false`.

### کارهای انجام‌نشده / در انتظار تأیید
- تأیید اولین اجرای خودکار cron (دقیقه‌های `2,12,22,32,42,52`) و ثبت روزهای سالم پیوسته تا ۱۴ روز (`ready=true`)
- اتصال اپ وب/اندروید به API جدید و قطع مسیر قبلی (فقط پس از ۱۴ روز و تأیید صریح کاربر)
- بازسازی APK برای اعمال `Freshness.java`/`PriceAlertJobService.java` (نیازمند درخواست صریح؛ نسخه APK تغییر نکرده)
- push/انتشار فاز ۳ (نیازمند درخواست صریح)

### ریسک‌ها
- کد PHP در سرور با موفقیت اجرا شد، اما `php -l` و `pure-test.php` هنوز در محیط دارای PHP اجرا نشده‌اند؛ job `php-api` در CI پس از push این را انجام می‌دهد.
- `PriceAlertJobService` جدید در APK فعلی نیست؛ تا بازسازی APK، هشدار پس‌زمینه اندروید از کد قدیمی استفاده می‌کند.
- rate limit و احراز هویت مدیریتی API به فاز ۴/۱۱ موکول است؛ CORS/توکن ingest/مسدودسازی lib فعلاً اعمال شده است.
- cron ingest خروجی را به `/dev/null` می‌فرستد؛ پایش موفقیت/خطا از طریق جدول `ingest_runs` در DB انجام می‌شود.

---

## فاز ۴ · 1.4 — کنترل دسترسی، اعتبارسنجی، محدودیت درخواست، CSP، اسرار، مجوزها و انتشار

**وضعیت:** کدنویسی و تست‌های محلی انجام شد — **در انتظار تأیید** برای بیلد واقعی APK با اسرار جدید، تست Java روی محیط Android و استقرار تغییرات API/تریال روی هاست

### تغییرات
- اعتبارسنجی به‌روزرسانی وب:
  - `update-core.js` جدید: نرمال‌سازی/اعتبارسنجی سخت SHA-256، allowlist دقیق URLهای APK، allowlist میزبان‌های redirect، انتخاب دقیق دارایی `goldyab-v<build>.apk`، رد draft/prerelease/تگ نامعتبر/دارایی تکراری/فقدان یا نقص digest/URL غیرمجاز.
  - `update.js`: استفاده از `verifyReleaseUpdate`؛ بنر/لینک فقط برای بسته تأییدشده با digest معتبر؛ رد بسته‌های بدون اطلاعات امنیتی کامل؛ حذف انتخاب آزاد دارایی با regex.
- سخت‌سازی به‌روزرسان بومی:
  - `twa/native/UpdateActivity.java`: الزام `sha` ۶۴ رقمی hex پیش از دانلود، بررسی سخت URL اولیه (HTTPS/بدون credential/پورت ۴۴۳/path بدون traversal)، اعتبارسنجی host/path هر redirect (GitHub/GitHubusercontent/Pages)، بررسی اجباری SHA-256 پس از دانلود، حذف شرط اختیاری بودن هش، بررسی packageName و versionCode بالاتر با `getPackageArchiveInfo` پیش از نصب.
  - `twa/install_native_updater.py`: `UpdateInstallActivity` با `exported="false"` و `android:usesCleartextTraffic="false"` در application؛ deep-linkهای update/alerts/trial حفظ شدند.
- CSP و کش وب:
  - `index.html`: افزودن `frame-src 'none'`؛ `trial.html` بازتولید شد (`trial.html is in sync`).
  - `sw.js`: افزودن `update-core.js` به `MODULES` و افزایش کش به `goldyab-v58`.
- API و تریال:
  - `server/api/schema.sql`: جدول `api_rate_limits` (کلید مرکب bucket_key/window_start + ایندکس پنجره).
  - `server/api/lib/bootstrap.php`: هدرهای امنیتی پاسخ JSON (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP)، `goldyab_rate_limit` با کلید hash شده `REMOTE_ADDR` (بدون اعتماد به X-Forwarded-For)، upsert اتمی، پاکسازی دوره‌ای، پاسخ `429 rate_limited` با `Retry-After` و رفتار fail-open با لاگ امن؛ تابع خالص `goldyab_rate_retry_after`.
  - `rates.php` (پیش‌فرض ۱۲۰/دقیقه)، `history.php` (۶۰/دقیقه) و `health.php` (۲۴۰/دقیقه) محدود شدند.
  - `server/trial.php`: فقط POST/OPTIONS با ۴۰۵/۲۰۴، سقف بدنه ۴ کیلوبایت، هدرهای امنیتی، rate limit SQLite بر پایه IP هش‌شده (۶۰/دقیقه) و خطای ۵۰۳ امن.
  - `pure-test.php`: تست‌های خالص مرزی rate limit اضافه شد.
- ساخت/انتشار APK:
  - `scripts/check-release.mjs` جدید: بررسی هماهنگی `config.js` با هر دو مانیفست (packageId/host/version/build/startUrl/webManifestUrl/signingKey/iconUrl) و خروجی `--expected-badging`.
  - `build-apk.yml` و `build-trial-apk.yml`: `permissions: contents: read`، الزام `ANDROID_KEYSTORE_B64`/`ANDROID_KEYSTORE_PASSWORD`/`ANDROID_EXPECTED_CERT_SHA256`، حذف کامل bootstrap key و artifact کلید/رمز، اجرای `check-release.mjs`، `apksigner verify --print-certs` و تطبیق اثر انگشت، بررسی `aapt dump badging` با نسخه مورد انتظار، تولید و آپلود `.apk.sha256`.
  - `.gitignore`: گسترش برای keystore/jks/p12/pem/key/env/config محلی/sqlite/db/log.
- تست جدید `phase4.test.mjs` (۵۲ تست) و به‌روزرسانی `repo.test.mjs`/CI برای اجرای آن و `check-release.mjs`.

### فرمان‌ها و نتیجه تست‌ها (محلی، Node)
```bash
node phase4.test.mjs          # 52 passed, 0 failed
node phase3.test.mjs          # 85 passed, 0 failed
node repo.test.mjs            # 27 passed, 0 failed
node upgrade.test.mjs         # 12 passed, 0 failed
node finance.test.mjs         # 52 passed, 0 failed
node engine.test.js           # 21 passed, 0 failed
node trial-core.test.mjs      # 19 passed, 0 failed
node scripts/check-release.mjs
node scripts/mk-trial.mjs --check
```
جمع: **۲۶۸ تست Node پاس**. تست PHP محلی اجرا نشد (PHP نصب نیست)؛ job `php-api` در CI پس از push و تست Java/APK نیازمند محیط Android/بیلد واقعی است.

### کارهای انجام‌نشده / در انتظار تأیید
- بیلد/انتشار APK جدید با کد native فازهای ۳ و ۴ (نیازمند تنظیم Secrets جدید امضا/اثر انگشت گواهی و درخواست صریح؛ نسخه فعلی 1.0.18/build 18 دست‌نخورده است)
- استقرار نسخه فاز ۴ روی هاست: آپلود فایل‌های به‌روز API/تریال و اجرای جدول `api_rate_limits` در DB (نیازمند تأیید صریح؛ نسخه مستقر فعلی فاقد rate limit است)
- اجرای `php -l`/CI پس از push و تست یکپارچه rate limit/هدرهای امنیتی روی سرور
- ادامه ۱۴ روز مقایسه موازی فاز ۳ و تصمیم اتصال اپ به API
- رفع ریسک هم‌شناسه بودن APK کامل/تریال (نیازمند تصمیم/بیلد جدا؛ در ریسک‌ها ثبت شد)
- push/انتشار فاز ۴ (نیازمند درخواست صریح)

### ریسک‌ها
- **ریسک باقی‌مانده محصول:** APK کامل و تریال همچنان یک package ID دارند؛ نصب کامل روی تریال محدودیت را برمی‌دارد. رفع کامل نیازمند تفکیک packageId/بیلد/سرور تریال است و در این فاز انجام نشد.
- `UpdateActivity` برای deep-link وب باید exported بماند؛ به‌جای بستن کامل، با allowlist URL/redirect، الزام SHA-256 و بررسی package/version محدود شده و امضای ناشر توسط PackageInstaller کنترل می‌شود.
- rate limit API در خطای DB/نبود جدول fail-open است تا سرویس نرخ از کار نیفتد؛ پس از استقرار باید جدول `api_rate_limits` روی DB ساخته شود.
- کد Java جدید محلی کامپایل نشده و بیلد واقعی APK/تست دستگاه هنوز انجام نشده؛ workflowهای سخت‌شده نیازمند Secrets امضا هستند و بدون آن‌ها عمداً fail می‌شوند.
- تریال همچنان به `age` اولیه ارسالی کلاینت تکیه می‌کند و هویت دستگاه/قفل سمت کلاینت قابل دست‌کاری است (فاز ۵).

---

## خلاصه فازهای ۳ تا ۱۲

| فاز | وضعیت | یادداشت |
| --- | --- | --- |
| ۳ · 1.3 | در انتظار تأیید | کد/تست محلی آماده، API روی هاست مستقر و HTTPS/DB/ingest واقعی و cron تأیید شد؛ ۱ روز از ۱۴ روز مقایسه موازی ثبت شد و PHP lint/CI و ادامه روزها باقی است |
| ۴ · 1.4 | در انتظار تأیید | کد/تست محلی آماده (۲۶۸ تست)؛ بیلد APK با اسرار امضا/اثر انگشت، تست Java/دستگاه و استقرار API/تریال روی هاست باقی است |
| ۵ · 1.5 | شروع نشده | نیازمند تصمیم/زیرساخت مجوز امضاشده |
| ۶ · 1.6 | شروع نشده | تعارض با دامنه فعلی (حباب/عیارها) |
| ۷ · 1.7 | شروع نشده | — |
| ۸ · 1.8 | شروع نشده | محدودیت تاریخچه ۸ روزه |
| ۹ · 1.9 | شروع نشده | نیازمند یکسان‌سازی منبع هشدار native |
| ۱۰ · 1.10 | شروع نشده | — |
| ۱۱ · 1.11 | شروع نشده | نیازمند فاز ۳/۵ |
| ۱۲ · 2.0 | شروع نشده | فاز پایانی |

### قدم بعدی پیشنهادی
- برای بستن فاز ۳: ادامه اجرای روزانه ابزار مقایسه تا ۱۴ روز پیوسته (`ready=true`)، پایش cron/`ingest_runs` و اجرای `php -l`/CI پس از push؛ سپس تصمیم درباره اتصال اپ و قطع مسیر قبلی.
- برای بستن فاز ۴: تنظیم Secrets امضای APK (`ANDROID_KEYSTORE_B64`، `ANDROID_KEYSTORE_PASSWORD`، `ANDROID_EXPECTED_CERT_SHA256`)، بیلد و تست APK روی دستگاه/شبیه‌ساز، استقرار فایل‌های API/تریال فاز ۴ و ایجاد جدول `api_rate_limits`؛ سپس push/CI و تصمیم درباره فاز ۵.
