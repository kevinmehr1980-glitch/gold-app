# پیشرفت فازهای GOLD-PLAN

## وضعیت کلی

- مبنای نقشه: نسخه `1.0.18` (build 18)
- HEAD مخزن در شروع فاز ۰: `b754982` — کامیت ارجاعی نقشه `6738bd3` در تاریخچه فعلی یافت نشد.
- قاعده: فقط فاز درخواستی انجام می‌شود؛ انتشار/push بدون درخواست صریح انجام نمی‌شود.
- فازهای ۰ تا ۲ با کامیت `d6fd47b` روی `main` push و روی GitHub Pages بررسی شدند (`app.js?v=31`، `engine.js?v=10`، کش `goldyab-v56`).
- فاز ۳ با کامیت `a6bab9c`، فاز ۴ با کامیت `9817372` و فاز ۵ (پس از تأیید کاربر) روی `main` push شدند؛ سرویس مجوز روی هاست مستقر شد و APKهای کامل/تریال با کد فازهای ۳ تا ۵ ساخته و تحویل شدند (`v1.0.18-full` و `v1.0.18-trial`). فاز ۶ با کامیت `fc4dfef`، فاز ۷ با کامیت `1e57001` و فاز ۸ با کامیت `e3e371f` روی `main` push شدند و CI/Pages آن‌ها موفق بود. تغییرات فاز ۹ اکنون محلی و بدون push هستند.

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

**وضعیت:** کدنویسی و تست‌های محلی انجام شد، استقرار فاز ۴ روی هاست (فایل‌های API، `trial.php` و جدول `api_rate_limits`) و بیلد واقعی APK کامل و تریال با اسرار امضا/تأیید گواهی انجام و زنده تأیید شد — **در انتظار تأیید** برای تست دستگاه واقعی و تصمیم انتشار (نسخه 1.0.18/build 18 و ریسک هم‌شناسه بودن)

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

### استقرار و تست زنده فاز ۴ روی هاست (۲۶ دسامبر ۲۰۲۶)
- **فایل‌های API (`goldyab.amin.ovh/public_html/api`):** `lib/bootstrap.php`، `v1/health.php`، `v1/history.php`، `v1/rates.php`، `schema.sql`، `README.md` و `tests/pure-test.php` از نسخه فاز ۴ آپلود و جایگزین شدند (`lib/freshness.php`، `lib/ingest-lib.php`، `lib/market.php`، `lib/.htaccess`، `tests/.htaccess`، `ingest.php`، `market.php`، `migrate.php` و `config.example.php` بدون تغییر/هم‌اندازه بودند).
- **جدول DB:** جدول `api_rate_limits` (ستون‌های `bucket_key`/`window_start`/`hits` و کلید اصلی مرکب) در دیتابیس `ovhamin_goldyab` روی MariaDB ساخته شد؛ سپس ردیف‌های واقعی rate limit در آن ثبت شدند.
- **`trial.php` (`amin.ovh/goldyab/trial.php`):** نسخه سخت‌شده فاز ۴ (۳٫۳۱KB) جایگزین نسخه قدیمی ۱٫۱۷KB شد.
- **نتیجه بررسی زنده:**
  - `api/v1/rates.php`، `health.php` و `history.php` → `200`؛ هدرهای `X-Content-Type-Options: nosniff`، `X-Frame-Options: DENY`، `Referrer-Policy: no-referrer`، `Permissions-Policy: geolocation=(), microphone=(), camera=()`، `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` و `X-Goldyab-Api: v1` روی پاسخ‌ها حاضرند؛ CORS و کش (`max-age=60` روی rates/history و `no-store` روی health) درست است؛ `api/v1/rates.php` همچنان ۱۷/۱۷ با `data/rates.json` مطابق است.
  - `api/lib/bootstrap.php` و `api/tests/pure-test.php` → `403` (مسدودسازی مستقیم فایل‌های داخلی).
  - rate limit: ۷۰ درخواست سریع به `history.php` → ۵۹ پاسخ `200` و ۱۱ پاسخ `429 {"error":"rate_limited"}` با هدر `Retry-After` (اولین ۴۲۹ در درخواست ۶۰ام، مطابق سقف ۶۰/دقیقه) و هدرهای امنیتی روی پاسخ ۴۲۹.
  - `trial.php`: `GET` → `405 {"error":"method_not_allowed"}`، `OPTIONS` → `204` با CORS مجاز، `POST` با `id` نامعتبر → `400 {"error":"bad id"}`، بدنه بزرگ → `413 {"error":"too_large"}`؛ هدرهای امنیتی کامل و `Cache-Control: no-store` حاضرند.
  - سرویس مجوز (`amin.ovh/goldyab/license.php`) بدون تغییر و سالم است (بررسی زنده قبلی: ۴۰۵/۲۰۴/۴۰۰/۴۱۳ و توکن امضاشده معتبر).

### بیلد APK و تست Java (۲۶ دسامبر ۲۰۲۶)
- اجرای اول workflowهای `Build APK` و `Build Trial APK` شکست خورد: `PriceAlertJobService.java` خطوط ۳۱۹ و ۳۳۶ از char literal چندکاراکتری `'۰۱۲۳۴۵۶۷۸۹'` استفاده می‌کردند (`error: unclosed character literal` / `illegal non-ASCII digit`) و مرحله `compileReleaseJavaWithJavac` شکست می‌خورد.
- رفع: تبدیل به رشته `"۰۱۲۳۴۵۶۷۸۹".charAt(c - '0')` در `twa/native/PriceAlertJobService.java` و افزودن تست رگرسیون در `phase9.test.mjs`؛ push کامیت `eb84d2a` و موفقیت `Test` (۹۹۴ تست).
- اجرای مجدد هر دو workflow روی `e49f7a2` (شامل کامیت رفع) موفق شد:
  - `Build APK` (run `51941466148`): همه مراحل از جمله `Prepare signing key`، `bubblewrap build`، `Verify APK signature, package and checksum` و `Upload APK` موفق.
  - `Build Trial APK` (run `51941468652`): همین مراحل با manifest تریال موفق.
- شواهد تأیید در لاگ CI: امضا با گواهی `CN=Goldyab` و تطابق SHA-256 گواهی با secret `ANDROID_EXPECTED_CERT_SHA256`؛ badging تأییدشده: `package: name='com.kevinmehr.goldyab' versionCode='18' versionName='1.0.18'`؛ فایل `.sha256` تولید و آپلود شد.
- artifactهای دانلودشده (بیرون از مخزن در `apk-build-phase4/`):
  - کامل: `apk-build-phase4/full/app-release-signed.apk` (4,167,980 بایت) — SHA-256 `01e5acb22118cd0d8767e2b0bba1fc055dab702d5cb2531d8a6700643a65df22`
  - تریال: `apk-build-phase4/trial/app-release-signed.apk` (4,167,980 بایت) — SHA-256 `0aac1288a4f755e4293d41fdd773707574a08d5fff9d1802cec9127b33618d5e`
- انتشار در GitHub Releases انجام نشد چون نسخه/build طبق دامنه فاز ۴ همان 1.0.18/18 است (به‌روزرسانی خودکار برای build همسان فعال نمی‌شود) و ریسک شدید هم‌شناسه بودن APK کامل/تریال طبق GOLD-PLAN مانع انتشار است. تست روی دستگاه/شبیه‌ساز Android در محیط محلی ممکن نبود.

### کارهای انجام‌نشده / در انتظار تأیید
- تست APKهای ساخته‌شده روی دستگاه/شبیه‌ساز واقعی Android (نصب، به‌روزرسانی/رد بسته نامعتبر، هشدار پس‌زمینه و ویجت)
- ادامه ۱۴ روز مقایسه موازی فاز ۳ و تصمیم اتصال اپ به API
- رفع ریسک هم‌شناسه بودن APK کامل/تریال (نیازمند تصمیم/بیلد جدا؛ در ریسک‌ها ثبت شد) — طبق GOLD-PLAN تا رفع این ریسک شدید، انتشار APK جدید انجام نمی‌شود
- انتشار APK جدید روی GitHub Releases (نیازمند تصمیم درباره نسخه/build جدید، رفع ریسک هم‌شناسه و درخواست صریح انتشار)

### ریسک‌ها
- **ریسک باقی‌مانده محصول:** APK کامل و تریال همچنان یک package ID دارند؛ نصب کامل روی تریال محدودیت را برمی‌دارد. رفع کامل نیازمند تفکیک packageId/بیلد/سرور تریال است و در این فاز انجام نشد.
- `UpdateActivity` برای deep-link وب باید exported بماند؛ به‌جای بستن کامل، با allowlist URL/redirect، الزام SHA-256 و بررسی package/version محدود شده و امضای ناشر توسط PackageInstaller کنترل می‌شود.
- rate limit API در خطای DB/نبود جدول fail-open است تا سرویس نرخ از کار نیفتد؛ جدول `api_rate_limits` روی DB ساخته شده و فعال است.
- کامپایل Java و بیلد/تأیید امضای APK کامل و تریال در CI موفق شد؛ تست رفتاری روی دستگاه واقعی هنوز انجام نشده است.
- بیلدهای کامل و تریال همچنان هم‌شناسه (`com.kevinmehr.goldyab`) و با build 18 هستند؛ تا رفع این ریسک شدید، انتشار انجام نمی‌شود.
- تریال همچنان به `age` اولیه ارسالی کلاینت تکیه می‌کند و هویت دستگاه/قفل سمت کلاینت قابل دست‌کاری است (فاز ۵).

---

## فاز ۵ · 1.5 — مدیریت دوره آزمایشی و اشتراک با زمان سرور و مجوز امضاشده

**وضعیت:** کد/تست، استقرار سرویس مجوز روی هاست و بیلد APK کامل/تریال انجام شد — **در انتظار تأیید** برای تست واقعی دستگاه (قطع شبکه/انقضا/تمدید/لغو/انتقال)

### تغییرات
- `docs/specs/phase-05.md` و `server/license-README.md` نوشته شد.
- `license-core.js` جدید (منطق خالص، بدون DOM):
  - توکن `gl1.<payload_b64url>.<sig_b64url>` با RSASSA-PKCS1-v1_5 / SHA-256 و کلید عمومی SPKI؛ اعتبارسنجی سخت claims (`v`، `typ`، `plan=trial|full`، `lid`، `sub=sha256(deviceId)`، `iat`، `exp`، `graceMs`).
  - ارزیابی با زمان امضاشده سرور (`iat`) + زمان سپری‌شده محلی؛ سقف مطلق `exp`، مهلت آفلاین `iat+graceMs`، تشخیص برگشت ساعت بیش از ۱۰ دقیقه؛ دلایل قفل `trial-expired`، `expired`، `offline-grace`، `clock`، `device-mismatch`، `invalid-license`.
  - ذخیره/ادغام سه‌محلی رکورد مجوز و ساعت با حفظ سخت‌گیرانه‌ترین وضعیت و اولویت رکورد لغو جدیدتر.
  - خروجی داده شخصی: فیلتر کلیدهای `goldyab.*`، پارس ایمن JSON، ساخت خروجی نسخه‌دار و نام فایل `goldyab-data-YYYY-MM-DD.json`.
- `config.js`: افزودن `LICENSE_URL` (`https://amin.ovh/goldyab/license.php`) و کلید عمومی `LICENSE_PUBLIC_KEY` (کلید خصوصی فقط بیرون از مخزن/روی سرور است).
- `trial.js` بازنویسی شد:
  - شناسه دستگاه پایدار (در اندروید `#did`؛ در مرورگر تولید تصادفی hex و ذخیره در localStorage/کوکی/IndexedDB).
  - همگام‌سازی امن با `license.php` (`status`/`activate`/`transfer`) با timeout ۸ ثانیه، بررسی امضا/دستگاه/claims پیش از ذخیره، عدم پذیرش پاسخ بدون امضای معتبر.
  - فعال‌سازی/تمدید با کد فعال‌سازی و انتقال دستگاه با کد انتقال؛ نمایش خطاهای امن (`device_mismatch`، `invalid_transfer`، `revoked`، `rate_limited`، ...).
  - بازآزمایی دوره‌ای/هنگام فوکوس/آنلاین‌شدن؛ مهاجرت رکورد تریال قدیمی به‌عنوان fallback آفلاین تا اولین اتصال موفق.
  - صفحه قفل برای همه دلایل (انقضا/لغو/مهلت آفلاین/ساعت/تعویض دستگاه/آفلاین اولیه) با فرم فعال‌سازی و بخش «مشاهده و خروجی داده‌های من» (نمایش JSON، دانلود فایل، کپی) بدون بارگذاری `app.js` و بدون اینترنت.
  - نمایش وضعیت اشتراک/تریال در تنظیمات و فرم فعال‌سازی/تمدید.
- سرور:
  - `server/license-lib.php`: نرمال‌سازی کد/شناسه/کد انتقال، ساخت claims، امضای RSA (`openssl_sign` SHA-256)، مدیریت DB SQLite (`trial`، `licenses`، `license_events`، `license_rate`)، خواندن تنظیمات بیرون از `public_html` و کلید خصوصی از فایل/محیط.
  - `server/license.php`: فقط POST/OPTIONS، سقف بدنه ۴ کیلوبایت، rate limit ۶۰/دقیقه بر پایه IP هش‌شده، هدرهای امنیتی/CORS محدود، اکشن‌های `status`/`activate`/`transfer`، خطاهای امن (`device_mismatch` 409، `invalid_transfer` 403، `revoked` 403، `rate_limited` 429، `license_unavailable` 503).
  - `server/license-admin.php` (فقط CLI): `create --days=N`، `list`، `show <id>`، `renew <id> --days=N`، `revoke <id>`، `transfer <id> [--hours=24]`؛ کد فقط هش‌شده ذخیره و رویدادها ثبت می‌شوند.
  - `server/license-pure-test.php`: تست خالص کد/claims/امضا/تأیید و رد دست‌کاری.
- `twa/native/TrialSyncActivity.java`: افزودن قفل native (`locked=1/0`) در کنار `expires` برای توقف هشدارهای پس‌زمینه در قفل/لغو.
- نسخه/کش: `trial.js?v=10`، `trial.css?v=2`، `sw.js` با `goldyab-v59` و افزودن `./license-core.js` به `TRIAL`؛ `scripts/mk-trial.mjs` (`TRIAL_JS_VERSION='10'` و `trial.css?v=2`) و بازتولید `trial.html`.
- تست جدید `phase5.test.mjs` (۶۵ تست) شامل امضا/دست‌کاری، دستگاه دیگر، مرزهای انقضا/مهلت آفلاین، برگشت ساعت، ادغام سه‌محلی، لغو/تمدید، قفل دستگاه منتقل‌شده قبلی، خروجی داده شخصی، CSP/کش/native و قرارداد سرور/CLI/CI؛ به‌روزرسانی `repo.test.mjs`، CI (اجرای `phase5.test.mjs`، lint همه فایل‌های PHP در `server/` و `license-pure-test.php`) و `.github/workflows/test.yml`.
- به‌روزرسانی مستندات مرتبط.

### فرمان‌ها و نتیجه تست‌ها (محلی، Node)
```bash
node phase5.test.mjs          # 65 passed, 0 failed
node phase4.test.mjs          # 52 passed, 0 failed
node phase3.test.mjs          # 85 passed, 0 failed
node repo.test.mjs            # 29 passed, 0 failed
node upgrade.test.mjs         # 12 passed, 0 failed
node finance.test.mjs         # 52 passed, 0 failed
node engine.test.js           # 21 passed, 0 failed
node trial-core.test.mjs      # 19 passed, 0 failed
node scripts/mk-trial.mjs --check
node scripts/check-release.mjs
```
جمع: **۳۳۵ تست Node پاس**. `trial.js` هم از نظر syntax با Node بررسی شد. PHP محلی نصب نیست؛ `php server/license-pure-test.php`، `php -l` و `phase5.test.mjs` در CI پس از push (و در صورت لزوم روی سرور) باید تأیید شوند. تست Java/APK واقعی انجام نشده است.

### کارهای انجام‌نشده / در انتظار تأیید
- تست واقعی سرور/دستگاه: قطع شبکه در مهلت آفلاین، انقضا، تمدید، لغو و انتقال دستگاه.
- تصمیم درباره اعمال اشتراک روی پوسته کامل `index.html` (در این فاز عمداً دست‌نخورده ماند تا مشتریان فعلی نسخه کامل قطع نشوند) و افزودن پنل مدیریت/پرداخت در فاز ۱۱.
- انتشار APK ساخته‌شده در GitHub Releases (فایل‌ها ساخته و تحویل شده‌اند؛ انتشار عمومی جداگانه نیازمند درخواست صریح است).

### ریسک‌ها
- امنیت کلاینت در برابر دست‌کاری کامل/پاک‌کردن هم‌زمان localStorage، کوکی و IndexedDB کامل نیست؛ شناسه دستگاه مرورگر با پاک‌کردن هر سه عوض می‌شود و تریال تازه می‌گیرد (در اندروید `#did` پایدارتر است).
- لغو/تمدید در حالت آفلاین تا پایان مهلت آفلاین/انقضا اعمال نمی‌شود؛ برای کاهش ریسک، مهلت آفلاین پیش‌فرض تریال ۲۴ ساعت و اشتراک ۷۲ ساعت است.
- کلید خصوصی امضا در این محیط بیرون از مخزن تولید/نگه داشته شده و باید با تأیید کاربر روی سرور قرار گیرد؛ مفقود شدن آن صدور مجوز را متوقف می‌کند و چرخش آن نیازمند انتشار کلید عمومی جدید در اپ است.
- `license-admin.php` باید فقط از CLI/SSH استفاده شود و در وب مسدود بماند؛ SQLite تک‌فایلی برای چند سرور/replication مناسب نیست.
- `trial.js` جدید فقط روی `trial.html` اعمال شد؛ نسخه کامل `index.html` همچنان بدون مجوز و دست‌نخورده است (طبق محدوده فاز).
- کد Java جدید محلی کامپایل نشده؛ PHP جدید محلی اجرا نشده و تأیید نهایی پس از CI/استقرار/دستگاه واقعی است.

---

## فاز ۶ · 1.6 — ماشین‌حساب‌های طلای ساخته‌شده، دست دوم، آب‌شده، تعویض، سکه، حباب، ارزش نظری و سربه‌سر

**وضعیت:** کدنویسی و تست‌های محلی انجام شد — **در انتظار تأیید** (بدون push/انتشار؛ نیازمند درخواست صریح)

### تغییرات
- `docs/specs/phase-06.md` نوشته شد.
- `engine.js` (فاز ۶، همه ۱۸ عیار و بدون DOM):
  - `CALC_ASSUMPTIONS` با فرضیات فارسی هر محاسبه‌گر.
  - `madeGold` (همان فرمول خرید نو با `valid`/`kind`/`assumptions`)، `usedGold` (دست دوم با کسری ٪)، `meltedGold` (آب‌شده با کسری ٪)، `exchangeGold` (تعویض با اعتبار قدیم و هزینه کامل جدید و محاسبه پرداختی/برگشتی).
  - `coinTheoretical` (ارزش نظری با پشتیبانی از ضرایب تاریخ‌دار)، `coinBubble` (حباب و درصد آن، فقط موتور و تست)، `coinBreakEven` (قیمت سربه‌سر گرم ۱۸ سکه با کسر کارمزد فروش) و `goldBreakEven` (سربه‌سر طلای ساخته‌شده).
  - همه توابع جدید در ورودی نامعتبر `valid: false`، `error` و فیلدهای عددی `NaN` برمی‌گردانند؛ توابع قبلی بدون تغییر ماندند.
- رابط کاربری:
  - کارت «طلای دست دوم» و «تعویض طلا» در تب خرید، کارت «طلای آب‌شده» در تب فروش با نتیجه‌های ریز و فرضیات کوتاه.
  - کارت سکه: نمایش «ارزش نظری هر سکه/کل» و «قیمت سربه‌سر گرم ۱۸ (با کارمزد فروش)»؛ عدد حباب طبق تصمیم قبلی کاربر نمایش داده نمی‌شود.
  - دکمه بازنشانی تنظیمات به متن کوتاه «مقادیر پیش‌فرض» تغییر کرد و همان رفتار بازنشانی را دارد؛ فیلدهای جدید در `settings.js`/`app.js` مقداردهی و به رویدادها وصل شدند.
  - راهنمای فرضیات کوتاه زیر کارت‌ها؛ ورودی نامعتبر پیام خطای فارسی می‌گیرد.
- نسخه/کش: `engine.js?v=11`، `app.js?v=33`، `trial.js?v=11`، `TRIAL_JS_VERSION='11'`، `sw.js` با کش `goldyab-v60` و `trial.html` بازتولید شد.
- تست جدید `phase6.test.mjs` (۱۰۴ تست) شامل نمونه‌های مرجع مستقل، ورودی‌های نامعتبر، فرضیات، سازگاری تاریخی ضرایب، قرارداد UI/مستندات و CI؛ `repo.test.mjs` به ۳۰ تست رسید و CI آن را اجرا می‌کند.
- مستندات به‌روزرسانی شد: `docs/formulas.md`، `docs/architecture.md`، `docs/testing-baseline.md`، `README.md`.

### فرمان‌ها و نتیجه تست‌ها (محلی، Node)
```bash
node phase6.test.mjs            # 104 passed, 0 failed
node phase5.test.mjs            # 65 passed, 0 failed
node phase4.test.mjs            # 52 passed, 0 failed
node phase3.test.mjs            # 85 passed, 0 failed
node repo.test.mjs              # 30 passed, 0 failed
node upgrade.test.mjs           # 12 passed, 0 failed
node finance.test.mjs           # 52 passed, 0 failed
node engine.test.js             # 21 passed, 0 failed
node trial-core.test.mjs        # 19 passed, 0 failed
node scripts/mk-trial.mjs --check
node scripts/check-release.mjs
```
جمع: **۴۴۰ تست Node پاس**. syntax فایل‌های تغییر‌یافته با Node بررسی شد. تست مرورگر/دستگاه واقعی انجام نشده و تغییرات push نشده‌اند.

### کارهای انجام‌نشده / در انتظار تأیید
- push فاز ۶ (نیازمند درخواست صریح) و بررسی Pages/CI پس از push.
- بیلد APK جدید برای اعمال تغییرات فاز ۶ در پوسته وب (نیازمند درخواست صریح؛ APK فعلی وب را از Pages بارگذاری می‌کند و به‌روزرسانی وب به‌تنهایی در آن دیده می‌شود، ولی نسخه native تغییر نکرده است).
- تأیید کسب‌وکار درباره فرضیات دست دوم/آب‌شده/تعویض و کسر کارمزد در سربه‌سر.
- تصمیم درباره نمایش عدد حباب در رابط کاربری (فعلاً طبق تصمیم قبلی کاربر حذف است).

### ریسک‌ها
- فرضیات جدید قرارداد تجاری نیستند و باید با عرف بازار تأیید شوند؛ تغییر آن‌ها می‌تواند نتایج محاسبه‌گرها را عوض کند.
- محاسبه‌های جدید در `engine.js` بدون گرد کردن انجام می‌شوند و فقط نمایش مبالغ مثل قبل تا هزار تومان گرد می‌شود؛ برای اعداد بسیار کوچک وزن/کسری ممکن است نمایش گرد شود.
- حباب در موتور هست ولی در UI نیست؛ اگر کاربر انتظار نمایش حباب را داشته باشد باید تصمیم جدید بگیرد (تعارض با قاعده «بدون نمایش عدد حباب»).

---

## فاز ۷ · 1.7 — سبد محلی چندگانه، تراکنش‌ها، میانگین موزون، سود، فاکتور، قفل و پشتیبان رمزگذاری‌شده

**وضعیت:** کدنویسی، تست و push انجام شد (`1e57001`) — CI/Pages موفق؛ تست واقعی دستگاه باقی است

### تغییرات
- `docs/specs/phase-07.md` نوشته شد.
- `portfolio-core.js` جدید (منطق خالص، بدون DOM/شبکه):
  - مدل `v:1` با `portfolios`، `transactions` و `security`؛ کلید حافظه `goldyab.portfolio.v1`.
  - تراکنش‌های `buy`، `sell` (جزئی/کامل)، `transfer` بین سبدها، `fee` (هزینه) همراه فاکتور/طرف حساب/توضیح.
  - `replayPortfolioDb` / `computePortfolio` / `computeAllPortfolios`: بازسازی کامل مانده‌ها از تراکنش‌ها و محاسبه میانگین موزون (با هزینه خرید در بهای تمام‌شده)، بهای تمام‌شده باقی‌مانده، ارزش روز، سود محقق‌شده، سود محقق‌نشده، سود کل و هزینه‌ها/کارمزدها.
  - `addPortfolio`، `setActivePortfolio`، `addTransaction`، `listTransactions`، `listInvoices`، `buildInvoice`؛ رد فروش/انتقال بیش از موجودی، شناسه تکراری، شماره فاکتور تکراری در همان سبد، سبد ناشناخته، ورودی نامعتبر/منفی و DB قفل‌شده بدون تغییر DB.
  - خروجی/ورودی نسخه‌دار `goldyab-portfolio-export` بدون قفل/PIN؛ `normalizePortfolioDb` برای بارگذاری ایمن و `parsePortfolioDb`/`parsePortfolioImport` برای اعتبارسنجی سخت‌گیرانه.
  - پشتیبان رمزگذاری‌شده `PBKDF2-SHA256` + `AES-GCM` با salt/iv تصادفی، رد رمز کوتاه/اشتباه/دست‌کاری؛ قفل PIN با هش PBKDF2 و بدون ذخیره PIN خام.
- `portfolio.js` جدید و تب «دارایی» در `index.html`:
  - انتخاب/افزودن سبد، خلاصه سبد فعال با نرخ جاری، فرم ثبت تراکنش با فیلدهای وابسته به نوع، لیست تراکنش‌ها، انتخاب و نمایش فاکتور.
  - قفل/باز کردن سبدها با PIN؛ خروجی JSON، پشتیبان رمزگذاری‌شده و بازیابی از فایل با تشخیص خودکار نوع فایل و تأیید جایگزینی.
  - همه عملیات محلی/آفلاین و بدون درخواست شبکه.
- اتصال: `config.js` (`LS_PORTFOLIO` و `state.portfolio`)، `app.js` (`initPortfolio`)، `render.js` (`renderPortfolio` در `renderAll`)؛ افزودن `portfolio-core.js` و `portfolio.js` به `MODULES` سرویس‌ورکر.
- نسخه/کش: `app.js?v=34`، `trial.js?v=12`، `TRIAL_JS_VERSION='12'`، کش `goldyab-v61` و بازتولید `trial.html`.
- تست جدید `phase7.test.mjs` (۱۵۴ تست) شامل نمونه‌های مرجع مستقل، رد فروش بیش از موجودی/ورود تکراری، انتقال/هزینه/فاکتور، سود محقق‌شده/نشده، قفل PIN، خروجی/بازیابی روی محیط خالی، پشتیبان رمزگذاری‌شده/رمز اشتباه/دست‌کاری و قرارداد رابط/آفلاین/CI؛ `repo.test.mjs` به ۳۱ تست رسید و CI آن را اجرا می‌کند.
- مستندات به‌روزرسانی شد: `docs/formulas.md`، `docs/architecture.md`، `docs/testing-baseline.md`، `docs/progress.md`، `README.md`، `AGENTS.md`.

### فرمان‌ها و نتیجه تست‌ها (محلی، Node)
```bash
node phase7.test.mjs            # 154 passed, 0 failed
node phase6.test.mjs            # 104 passed, 0 failed
node phase5.test.mjs            # 65 passed, 0 failed
node phase4.test.mjs            # 52 passed, 0 failed
node phase3.test.mjs            # 85 passed, 0 failed
node repo.test.mjs              # 31 passed, 0 failed
node upgrade.test.mjs           # 12 passed, 0 failed
node finance.test.mjs           # 52 passed, 0 failed
node engine.test.js             # 21 passed, 0 failed
node trial-core.test.mjs        # 19 passed, 0 failed
node scripts/mk-trial.mjs --check
node scripts/check-release.mjs
```
جمع: **۵۹۴ تست Node پاس**. بررسی مرورگر با `html_preview` برای تب دارایی انجام می‌شود؛ تغییرات push نشده‌اند.

### کارهای انجام‌نشده / در انتظار تأیید
- push فاز ۷ (نیازمند درخواست صریح) و بررسی CI/Pages پس از push.
- تست مرورگر واقعی/دستگاه برای فرم تراکنش، بازیابی فایل و قفل با PIN.
- همگام‌سازی ابری اختیاری است و پیاده‌سازی نشد؛ داده‌ها فقط محلی می‌مانند.
- ویرایش/حذف تراکنش‌های ثبت‌شده در این فاز نیست (برای حفظ سوابق).

### ریسک‌ها
- قفل PIN فقط دسترسی به تب را روی همان دستگاه می‌بندد و داده‌های `localStorage` را رمزنگاری نمی‌کند؛ برای نگهداری امن باید از پشتیبان رمزگذاری‌شده استفاده شود.
- فرضیات میانگین موزون (شامل هزینه خرید)، نحوه اعمال هزینه انتقال/هزینه مستقل و ترتیب زمانی تراکنش‌ها نیازمند تأیید کسب‌وکار است.
- پاک‌کردن داده‌های مرورگر سبد محلی را هم پاک می‌کند؛ فقط خروجی/پشتیبان‌گیری دستی محافظت می‌کند (پشتیبان‌گیری خودکار وجود ندارد).
- تغییر نسخه/کش نیازمند به‌روزرسانی PWA/APK پس از تأیید و push است.

---

## فاز ۸ · 1.8 — نمودار شمسی چندبازه، مقایسه بازده، حباب، افت، نقاط معامله و شبیه‌سازی تاریخی

**وضعیت:** انجام‌شده و روی `main` push شد (کامیت `e3e371f`؛ CI Test و Pages موفق و نسخه زنده تأیید شد) — تست دستگاه واقعی باقی است

### تغییرات
- `docs/specs/phase-08.md` نوشته شد (هدف، محدوده، فرضیات/محدودیت‌ها، معیار پذیرش و تست‌ها).
- `analytics-core.js` جدید (منطق خالص بدون DOM/شبکه):
  - تقویم شمسی خالص (میلادی↔شمسی، قالب‌های `full`/`md`/`ym`، ساعت تهران با آفست ثابت `+03:30`) بدون اتکا به ICU.
  - `parseHistory`/`cleanPoints` با اعتبارسنجی بازه گرم ۱۸، مرتب‌سازی و حذف زمان تکراری.
  - بازه‌های `24h`/`3d`/`7d`/`all` با `filterRange`، نقطه لنگر قبل از شروع، تشخیص پوشش ناقص/پایان زودهنگام داده (`limitedByHistory`) و `no_data`؛ شکاف بیش از ۲ ساعت با `findGaps` و قطع خط با `splitSegments`.
  - `computeSeriesStats`/`computeDrawdown` شامل تغییر مبلغ/درصد، کمترین/بیشترین با زمان، حداکثر افت از سقف با سقف/کف و زمان، و افت جاری از سقف.
  - `yieldComparison`/`compareRanges`: بازده ناخالص قیمت در برابر بازده خالص پس از هزینه خرید و کارمزد فروش.
  - `selectTradeMarkers`: خرید/فروش سبد فعال در بازه (بدون انتقال/هزینه) با مرتب‌سازی زمانی.
  - `simulateHistorical`: خرید یک‌جا در ابتدای بازه با هزینه خرید و کارمزد فروش، گرم خریداری‌شده، هزینه‌ها، ارزش پایان، سود/زیان و درصد بازده؛ خطاهای `invalid_amount`/`invalid_fee`/`insufficient_data`/`no_data`.
- `chart.js` توسعه یافت:
  - انتخابگر بازه (۲۴ ساعت/۳ روز/۷ روز/همه، پیش‌فرض ۷ روز) با `state.chartRange`؛ رندر SVG با محور زمان شمسی (ساعت تهران برای ۲۴ ساعت و تاریخ شمسی برای بقیه)، مقیاس زمانی واقعی، قطع خط در شکاف‌ها، نشانگر نقاط خرید/فروش سبد فعال و به‌روزرسانی با رویداد سبد.
  - کارت آمار بازه (بازه واقعی، پوشش داده، حداکثر افت و افت جاری)، هشدار محدودیت تاریخچه/شمارش شکاف و خلاصه نقاط معامله؛ کش تاریخچه با همان کلید قبلی `goldyab.history.v1`.
- `analytics.js` جدید:
  - کارت «مقایسه بازده»: جدول بازده ناخالص/خالص برای هر چهار بازه با هزینه خرید مؤثر از تنظیمات (اجرت/سود/مالیات) و کارمزد فروش تنظیمات؛ ذکر صریح نبود تاریخچه سکه/ارز.
  - کارت «شبیه‌سازی تاریخی»: ورودی مبلغ و نمایش گرم خریداری‌شده، هزینه خرید، کارمزد فروش، ارزش پایان، سود/زیان و درصد بازده برای بازه انتخابی با هزینه‌های فعلی و هشدار محدودیت/شکاف.
  - کارت «حباب سکه امامی»: قیمت بازار، ارزش نظری، حباب هر سکه و درصد با `coinBubble` موتور (عکس لحظه‌ای).
- `index.html`/`config.js`/`render.js`/`app.js`/`sw.js`/`trial.html`:
  - افزودن کارت‌های تحلیل به تب نرخ‌ها، `state.chartRange='7d'`، اتصال `initAnalytics`/`initChartRangeEvents`، رویدادهای `goldyab:range`/`goldyab:history`/`goldyab:portfolio` و `renderAnalytics` در `renderAll`.
  - رفع کوچک رابط فاز ۷: دکمه «افزودن سبد» به دکمه اصلی طلایی تغییر کرد تا با فیلد نام سبد یکسان به نظر نرسد.
  - افزودن `analytics-core.js` و `analytics.js` به `MODULES`؛ نسخه‌ها: `app.js?v=35`، `styles.css?v=26`، `trial.js?v=13`، `TRIAL_JS_VERSION='13'`، کش `goldyab-v62` و بازتولید `trial.html`.
- تست جدید `phase8.test.mjs` (۱۲۰ تست): تقویم شمسی/مرز تهران، پاک‌سازی/پارس، بازه/لنگر/محدودیت، شکاف/قطعه، آمار و افت با نمونه مرجع، بازده ناخالص/خالص، نقاط معامله، شبیه‌سازی، حباب با نمونه مرجع، داده واقعی `data/history.json`، خطاها و قرارداد رابط/آفلاین/CI/مستندات؛ `repo.test.mjs` به ۳۲ تست رسید و CI آن را اجرا می‌کند.
- مستندات به‌روزرسانی شد: `docs/formulas.md`، `docs/architecture.md`، `docs/testing-baseline.md`، `docs/progress.md`، `README.md`، `AGENTS.md`.

### فرمان‌ها و نتیجه تست‌ها (محلی، Node)
```bash
node phase8.test.mjs            # 120 passed, 0 failed
node phase7.test.mjs            # 154 passed, 0 failed
node phase6.test.mjs            # 104 passed, 0 failed
node phase5.test.mjs            # 65 passed, 0 failed
node phase4.test.mjs            # 52 passed, 0 failed
node phase3.test.mjs            # 85 passed, 0 failed
node repo.test.mjs              # 32 passed, 0 failed
node upgrade.test.mjs           # 12 passed, 0 failed
node finance.test.mjs           # 52 passed, 0 failed
node engine.test.js             # 21 passed, 0 failed
node trial-core.test.mjs        # 19 passed, 0 failed
node scripts/mk-trial.mjs --check
node scripts/check-release.mjs
```
جمع: **۷۱۴ تست Node پاس**. بررسی مرورگر با `html_preview` انجام شد (بازه‌ها، محور شمسی، کارت‌های مقایسه بازده/شبیه‌سازی/حباب و نشانگر معامله سبد)؛ تغییرات push نشده‌اند.

### کارهای انجام‌نشده / در انتظار تأیید
- push فاز ۸ انجام شد (`e3e371f`) و CI/Pages موفق بود؛ نسخه زنده با `chart-ranges`، `bubble-result`، `app.js?v=35`، `styles.css?v=26` و کش `goldyab-v62` تأیید شد.
- تست مرورگر واقعی/دستگاه برای نمودار، شبیه‌سازی و تعامل با سبد/تنظیمات.
- تاریخچه سکه/ارز/تورم موجود نیست؛ مقایسه بازده بین دارایی‌ها و شبیه‌سازی بلندمدت/DCA در این فاز نیست.
- تاریخچه `data/history.json` در حال حاضر حدود ۶ روز است؛ بازه‌های بلندتر فقط همان داده را با هشدار محدودیت نشان می‌دهند.

### ریسک‌ها
- محدودیت داده تاریخچه (فقط گرم ۱۸ و کوتاه) ممکن است بازه‌های ۷ روز/همه و شبیه‌سازی را محدود نشان دهد؛ این محدودیت عمداً در رابط ذکر می‌شود.
- نمایش حباب سکه امامی یک عکس لحظه‌ای و بدون تاریخچه است و ممکن است با تغییر سریع قیمت سکه/گرم ۱۸ تغییر کند؛ فرض ارزش نظری نیازمند تأیید کسب‌وکار است.
- تقویم شمسی با آفست ثابت تهران است و تغییر ساعت رسمی سال‌های دور را پوشش نمی‌دهد.
- هزینه خرید مؤثر در مقایسه بازده/شبیه‌سازی از تنظیمات فعلی گرفته می‌شود؛ تغییر تنظیمات، نتایج شبیه‌سازی را تغییر می‌دهد.

---

## فاز ۹ · 1.9 — هشدار قیمت، درصد، حباب و سود، ساعات سکوت، سابقه، ویجت و اجرای پس‌زمینه اندروید

**وضعیت:** کد/تست محلی انجام و روی `main` push شد (کامیت `9c40b45`؛ CI Test و Pages موفق و نسخه زنده تأیید شد) — **در انتظار تأیید و تست دستگاه واقعی**

### تغییرات
- `docs/specs/phase-09.md` نوشته شد (هدف، محدوده، فرضیات/محدودیت‌ها، رفتار مورد انتظار، معیار پذیرش و خارج از محدوده).
- `alerts-core.js` توسعه یافت (منطق خالص بدون DOM/شبکه):
  - داده نسخه `v:2` با سازگاری کامل داده قدیمی `goldyab.alerts.v1` (`gold/coin hi/lo`، `fired`) و نرمال‌سازی سخت‌گیرانه آستانه‌ها، ساعت‌ها، `lastFired` و سابقه.
  - قواعد جدید: درصد تغییر ۲۴ ساعته گرم ۱۸ (افزایش/کاهش)، حباب سکه امامی بالاتر از آستانه، سود کل سبد فعال بالاتر از آستانه تومان؛ همراه با قواعد قیمت موجود.
  - `isQuietTime` به وقت تهران `+03:30` شامل بازه عبوری از نیمه‌شب (شروع شامل، پایان غیرشامل)؛ در سکوت هیچ ارزیابی/اعلان/تغییر `fired` انجام نمی‌شود.
  - `evaluateAlerts`: ارزیابی خالص با پرچم تازگی هر ورودی؛ نرخ کهنه/نامعتبر ارزیابی نمی‌شود و `fired` قبلی را پاک نمی‌کند؛ هر عبور یک‌بار اعلان/ثبت می‌شود؛ با برگشت شرط `fired` پاک می‌شود؛ کول‌داون ۱۰ دقیقه‌ای از اعلان تکراری در نوسان سریع جلوگیری می‌کند؛ سابقه حداکثر ۵۰ رویداد اخیر با جدیدترین در ابتدا؛ متن فارسی با ارقام فارسی.
- `alerts.js` توسعه یافت:
  - بارگذاری/ذخیره در همان کلید `goldyab.alerts.v1` با مهاجرت خودکار؛ فیلدهای جدید تنظیمات (درصد افزایش/کاهش ۲۴ ساعته، حباب بیش از، سود سبد فعال بیش از، ساعات سکوت با فعال‌سازی/شروع/پایان) و اعتبارسنجی با پیام خطا.
  - محاسبه مرجع ۲۴ ساعته از تاریخچه محلی (`getHistoryPoints`، نزدیک‌ترین نقطه با تحمل ۶ ساعت)، حباب سکه امامی با `E.coinBubble` و سود سبد فعال با `computePortfolio`؛ نبود داده لازم یعنی عدم ارزیابی قاعده (بدون داده ساختگی).
  - ذخیره سابقه، نمایش ۱۰ رویداد آخر در کارت «سابقه هشدارها» با نوع/زمان/متن و دکمه پاک‌کردن؛ حفظ `fired`/`lastFired`/سابقه برای آستانه‌های بدون تغییر؛ اعلان مرورگر در APK ساکت است تا با اعلان بومی تکرار نشود.
  - `syncBackgroundAlerts` payload نسخه ۲ شامل قیمت/درصد/حباب/سود/سکوت/`fired`/`lastFired` و خلاصه سبد فعال (`weight/cost/realizedProfit`).
- `index.html`/`styles.css`/`live.js`/نسخه‌ها:
  - افزودن فیلدهای جدید و کارت سابقه در تب تنظیمات، استایل `.check-row`/`.alert-history*`؛ `live.js` رویدادهای `online` (دریافت زودهنگام نرخ تازه/بررسی هشدار) و `offline` (نمایش وضعیت قطع شبکه بدون توقف برنامه) را مدیریت می‌کند.
  - نسخه‌ها: `app.js?v=36`، `styles.css?v=27`، `trial.js?v=14`، `TRIAL_JS_VERSION='14'`، کش `goldyab-v63` و بازتولید `trial.html`.
- بومی اندروید:
  - `AlertSyncActivity.java`: پذیرش نسخه ۱ و ۲ و ورودی JSON خام یا Base64 (رفع ناسازگاری مسیر وب/بومی)، اعتبارسنجی آستانه‌های جدید/ساعت‌ها/خلاصه سبد، پاک‌کردن `fired` فقط برای قاعده تغییرکرده و نگهداری `FIRED` در SharedPreferences، محاسبه ساعات سکوت تهران، به‌روزرسانی ویجت.
  - `PriceAlertJobService.java`: ارزیابی چهار نوع هشدار (درصد با مرجع ۲۴ ساعته از `data/history.json`، حباب با وزن/خلوص سکه امامی، سود با خلاصه سبد همگام‌شده)، ساعات سکوت، به‌روزرسانی ویجت با آخرین نرخ‌ها، ثبت سابقه کوتاه ۲۰تایی و آخرین هشدار برای ویجت، حفظ قواعد تازگی (`Freshness.isAlertFresh`) وordering مورد انتظار تست فاز ۳، شناسه‌های اعلان مجزا، retry/stop و گیت‌های مجوز/تریال/اعلان؛ JobScheduler پایدار با شبکه اجباری، دوره ۱۵ دقیقه، backoff خطی و persisted.
  - `GoldWidgetProvider.java` + `goldyab_widget.xml` + `gold_widget_info.xml`: ویجت صفحه اصلی با قیمت گرم ۱۸/سکه امامی، زمان بررسی و آخرین هشدار و کلیک برای باز کردن `LauncherActivity`.
  - `install_native_updater.py`: کپی منابع ویجت به `res/layout`/`res/xml` و ثبت receiver ویجت در manifest (حتی اگر manifest قبلاً تزریق شده باشد).
- تست‌ها/CI/مستندات:
  - تست جدید `phase9.test.mjs` (۱۵۷ تست) با نمونه‌های مرجع مستقل، مرزها، مهاجرت، سکوت، کول‌داون، کهنگی، سابقه، payload/نسخه‌ها، قرارداد Java/JobScheduler/ویجت/نصب‌کننده/CI/مستندات.
  - `upgrade.test.mjs` انتظار ساختار خالی v2 را به‌روز کرد؛ تست‌های نسخه فاز ۵/۷/۸ و `repo.test.mjs` به‌روز شدند؛ CI مرحله `phase9.test.mjs` را اضافه کرد.
  - مستندات: `docs/formulas.md`، `docs/architecture.md`، `docs/testing-baseline.md`، `docs/progress.md`، `README.md`، `AGENTS.md`.

### فرمان‌ها و نتیجه تست‌ها (محلی، Node)
```bash
node phase9.test.mjs            # 157 passed, 0 failed
node phase8.test.mjs            # 120 passed, 0 failed
node phase7.test.mjs            # 154 passed, 0 failed
node phase6.test.mjs            # 104 passed, 0 failed
node phase5.test.mjs            # 65 passed, 0 failed
node phase4.test.mjs            # 52 passed, 0 failed
node phase3.test.mjs            # 85 passed, 0 failed
node repo.test.mjs              # 33 passed, 0 failed
node upgrade.test.mjs           # 12 passed, 0 failed
node finance.test.mjs           # 52 passed, 0 failed
node engine.test.js             # 21 passed, 0 failed
node trial-core.test.mjs        # 19 passed, 0 failed
node scripts/mk-trial.mjs --check
node scripts/check-release.mjs
```
جمع: **۸۷۳ تست Node پاس**. بررسی مرورگر با `html_preview` انجام شد (وجود همه فیلدهای جدید/سابقه، ذخیره و بازخوانی payload نسخه ۲ شامل درصد/حباب/سود/ساعات سکوت). Java/Android SDK محلی نصب نیست؛ قرارداد بومی به‌صورت تست ایستا بررسی شد و بیلد/تست دستگاه باقی است. تغییرات push نشده‌اند.

### کارهای انجام‌نشده / در انتظار تأیید
- push فاز ۹ انجام شد (`9c40b45`) و CI Test/Pages موفق بود؛ نسخه زنده با `app.js?v=36`، `styles.css?v=27`، `trial.js?v=14`، کش `goldyab-v63`، فیلدهای جدید هشدار و `alerts-core.js` نسخه ۲ تأیید شد.
- بیلد APK جدید و تست روی دستگاه واقعی طبق معیار پذیرش: قطع شبکه، محدودیت باتری/Doze، بازگشت اتصال، نمایش ویجت و اعلان‌های پس‌زمینه هر چهار نوع هشدار (Java/Android SDK در محیط محلی نیست).
- تست مرورگر واقعی/دستگاه برای اعلان وب، ساعات سکوت و سابقه با نرخ زنده.
- تأیید فرضیات کسب‌وکار: درصد ۲۴ ساعته گرم ۱۸ با تحمل ۶ ساعت، حباب/سود یک‌طرفه، ساعات سکوت تهران با آفست ثابت و کول‌داون ۱۰ دقیقه.
- همگام‌سازی دوطرفه سابقه وب/بومی و هشدار درصد برای سکه/ارز در این فاز نیست.

### ریسک‌ها
- زمان‌بندی JobScheduler حدودی است و Doze/محدودیت باتری OEM می‌تواند زمان بررسی را عقب بیندازد؛ ویجت با آخرین نرخ ذخیره‌شده به‌روز می‌شود.
- هشدار درصد به تاریخچه محلی/فایل `data/history.json` وابسته است؛ نبود تاریخچه کافی یا خطای دریافت آن فقط قاعده درصد را در آن چرخه غیرفعال می‌کند.
- سابقه وب و بومی جدا هستند و اعلان وب در APK عمداً ساکت است؛ ممکن است رویدادهای بومی در سابقه وب دیده نشوند تا وقتی برنامه باز و نرخ تازه بررسی شود.
- تغییرات Java بدون کامپایل محلی فقط با تست قرارداد و بیلد CI تأیید می‌شوند؛ احتمال خطای کامپایل جزئی تا اولین بیلد وجود دارد.

---

## فاز ۱۰ · 1.10 — طراحی یکپارچه، تم روشن/تاریک، فرم عددی و دسترس‌پذیری

**وضعیت:** کد/تست انجام و روی `main` push شد (کامیت `9ffee4f`؛ CI `Test#17` و Pages `#1008` موفق و نسخه زنده تأیید شد) — **در انتظار تست دستگاه واقعی**

### تغییرات
- `docs/specs/phase-10.md` نوشته شد (هدف، محدوده، فرضیات/محدودیت‌ها، رفتار مورد انتظار، معیار پذیرش و خارج از محدوده).
- `design-core.js` (منطق خالص بدون DOM/شبکه):
  - `THEME_PREFS` (`dark/light/system`) و `THEME_DEFAULT='dark'`، `normalizeThemePref`، `resolveTheme(pref, systemLight)`، `nextThemePref`.
  - `FONT_PREFS` (`normal/large/xlarge`) و `FONT_DEFAULT='normal'`، `normalizeFontPref`، `fontScale` (۱/۱٫۱۲۵/۱٫۲۵).
  - `NAV_TABS` (پنج بخش خانه/بازار/محاسبه/دارایی/بیشتر با عنوان و توضیح)، `CALC_PANES` (خرید/فروش/سکه)، `normalizeNavKey`، `normalizeCalcKey`، `navTitle`.
- ناوبری یکپارچه پنج‌بخشی در `index.html`/`trial.html`:
  - بخش‌ها: `page-home` (قیمت لحظه‌ای، نمودار، مقایسه بازده، شبیه‌سازی، حباب + میان‌برهای سریع)، `page-market` (مظنه، ارز، سکه‌های بانک مرکزی و پارسیان، به‌روزرسانی/اشتراک)، `page-calc` با زیرتب‌های `page-buy`/`page-sell`/`page-coin`، `page-portfolio` (بدون تغییر عملکرد)، `page-more` (ظاهر و دسترس‌پذیری، تنظیمات نرخ/درصد/هشدار/سابقه/درباره).
  - همه شناسه‌های قبلی (نمودار، هشدارها، دارایی، ورودی‌ها، `resetBtn` و…) حفظ شدند؛ ساختار `main#main`، `skip-link`، `role=tablist/tab/tabpanel`، `aria-label` روی نوار پایین، دکمه‌های آیکونی با برچسب، ناحیه `#net-state` (`role=status`)، یادداشت `#loading-note`.
- `ui.js`:
  - ناوبری تب‌های پنج‌گانه با ARIA، کیبورد (Arrow/Home/End) و میان‌برهای `data-goto`؛ زیرتب‌های محاسبه با `role=tab/tabpanel`، `aria-selected`/`aria-hidden` و کیبورد.
  - تم: ذخیره در `goldyab.theme` با مهاجرت مقادیر قدیمی، حالت «خودکار سیستم» با گوش‌دادن به `prefers-color-scheme`، دکمه سریع هدر، هماهنگی `theme-color`، `aria-label`/`aria-pressed`؛ اندازه متن در `goldyab.font` با `data-font` روی `<html>` و `aria-pressed`.
- `styles.css`:
  - پالت روشن/تاریک با کنتراست حداقل AA برای متن/متن کم‌رنگ/طلایی/سبز/قرمز روی پس‌زمینه/کارت/کارت۲؛ `tabular-nums`، `overflow-wrap`، حداقل اندازه لمسی ۴۴px، فوکوس واضح، `skip-link`، بنرهای وضعیت و `body.loading`، شبکه دوستونه تبلت، تک‌ستونه موبایل کوچک (`max-width: 360px`)، اندازه‌های فونت ریشه ۱۶/۱۸/۲۰px با `rem`، `prefers-reduced-motion`.
- `render.js`/`live.js`:
  - `renderConnectivity()` با تشخیص آفلاین (`navigator.onLine === false`)، بارگذاری («در حال دریافت نرخ‌ها…»)، خطای شبکه/نرخ نامعتبر/ذخیره‌نشدن؛ `aria-busy` روی `#main`؛ حفظ نرخ ذخیره‌شده/دستی در قطع اتصال و به‌روزرسانی روی `online`/`offline`.
- `input.js`:
  - فرم عددی مقاوم: پذیرش ارقام فارسی/عربی/لاتین، نقطه اعشار لاتین و ممیز فارسی، حذف جداکننده‌ها/فاصله‌ها، حذف صفرهای ابتدایی اضافه، ورودی خالی/نامعتبر دست‌نخورده، حفظ مکان‌نمای منطقی؛ قرارداد خطای دسترس‌پذیر (`aria-invalid`/`aria-errormessage`/`role=alert`) حفظ شد.
- نسخه‌ها/کش/CI/مستندات:
  - `app.js?v=40`، `styles.css?v=30`، `trial.js?v=18`، `TRIAL_JS_VERSION='18'`، کش `goldyab-v67`، افزودن `./design-core.js` به `MODULES`، بازتولید `trial.html`.
  - تست جدید `phase10.test.mjs` (۱۱۹ تست) شامل منطق خالص تم/فونت/ناوبری، قرارداد HTML/CSS/JS، محاسبه کنتراست WCAG پالت‌ها، فرم عددی، وضعیت‌های بارگذاری/آفلاین/خطا، نسخه‌ها، CI/مستندات و پولیش جدول مقایسه بازده/کارت آمار نمودار.
  - تست‌های نسخه فاز ۵/۷/۸/۹ و `repo.test.mjs` به‌روزرسانی شدند؛ CI مرحله `phase10.test.mjs` را اضافه کرد.
- پولیش بعد از تست زنده (push شد — کامیت `830276d`):
  - کارت نمودار: `#chart-days` حالا فقط برچسب بازه انتخاب‌شده را نشان می‌دهد؛ بخش آمار به `stats-panel` با ردیف «بازه واقعی» طلایی، دو کاشی «پوشش داده» و «افت جاری از سقف» و کاشی تمام‌عرض «حداکثر افت از سقف» با درصد و مبلغ جدا تبدیل شد؛ چیپ‌های سبز/قرمز بیشترین/کمترین و متن کوتاه‌تر هشدار محدودیت تاریخچه/شکاف.
  - کارت مقایسه بازده: جدول سه‌ستونه (`بازه | ناخالص | خالص`) با علامت +/− صریح و رنگ سبز/قرمز، حذف تکرار «ناخالص/خالص» در هر ردیف، ستاره و پانویس یک‌بار برای بازه‌های محدود، و یادداشت کوتاه‌تر هزینه‌ها/نبود تاریخچه سکه و ارز؛ عنوان کارت «مقایسه بازده · ناخالص و خالص».
  - بررسی بصری محلی در ۳۹۰px تیره و ۳۲۰px روشن با فونت «خیلی بزرگ»: بدون سرریز افقی/جدول و خوانایی بهتر؛ `node phase10.test.mjs` اکنون ۱۱۹ تست.

### فرمان‌ها و نتیجه تست‌ها (محلی، Node)
```bash
node phase10.test.mjs           # 119 passed, 0 failed
node phase9.test.mjs            # 157 passed, 0 failed
node phase8.test.mjs            # 120 passed, 0 failed
node phase7.test.mjs            # 154 passed, 0 failed
node phase6.test.mjs            # 104 passed, 0 failed
node phase5.test.mjs            # 65 passed, 0 failed
node phase4.test.mjs            # 52 passed, 0 failed
node phase3.test.mjs            # 85 passed, 0 failed
node repo.test.mjs              # 34 passed, 0 failed
node upgrade.test.mjs           # 12 passed, 0 failed
node finance.test.mjs           # 52 passed, 0 failed
node engine.test.js             # 21 passed, 0 failed
node trial-core.test.mjs        # 19 passed, 0 failed
node scripts/mk-trial.mjs --check
node scripts/check-release.mjs
```
جمع: **۹۹۴ تست Node پاس**. بررسی مرورگر با `html_preview` انجام شد: موبایل کوچک ۳۲۰px، موبایل ۳۶۰/۴۲۰px و تبلت ۸۲۰px؛ تم تیره/روشن و خودکار سیستم، فونت بزرگ/خیلی بزرگ، سوئیچ زیرتب‌های محاسبه، فرم عددی اعشاری، خطای فیلد، وضعیت آفلاین/بارگذاری، نبود سرریز افقی (۰px) و ذخیره ترجیح تم/فونت.

### تست زنده (۲۶ دسامبر ۲۰۲۶ — مرورگر/HTTP روی نسخه زنده)
- **GitHub Pages:** `index.html`/`trial.html`/`sw.js` نسخه‌های `app.js?v=39`، `styles.css?v=30`، `trial.js?v=17`، کش `goldyab-v66` را داشتند؛ سرویس‌ورکر فعال با ۵۲ فایل کش‌شده شامل `app.js?v=39`، `styles.css?v=30` و `trial.js?v=17`.
- **API هاست (`goldyab.amin.ovh/api/v1`):** `health.php` → `200` و `db:ok`؛ `rates.php` هر ۱۷ دارایی را مطابق `data/rates.json` برگرداند (۱۷/۱۷)؛ `history.php` با ۱۹ نقطه؛ CORS و کش درست. هدرهای امنیتی کامل فاز ۴ (X-Frame-Options/CSP/Referrer-Policy) هنوز روی API مستقر نیست و `trial.php` قدیمی روی هاست `GET`/`OPTIONS` را ۴۰۰ (`bad id`) و بدون هدرهای امنیتی پاسخ می‌دهد — تأییدکننده باقی‌ماندن استقرار فاز ۴ روی هاست.
- **سرویس مجوز (`amin.ovh/goldyab/license.php`):** GET → ۴۰۵، OPTIONS → ۲۰۴ با CORS، هدرهای امنیتی موجود؛ `status` توکن امضاشده `gl1.*` با کلید عمومی اپ تأیید شد (`plan=trial`، ۳ روز + ۱ روز مهلت آفلاین، `sub` ۶۴hex)، درخواست تکراری همان `lid/exp` را داد؛ `id`/`action`/`code` نامعتبر ۴۰۰، فعال‌سازی/انتقال با کد جعلی ۴۰۴، بدنه بزرگ ۴۱۳. صفحه `trial.html` با تریال ۳ روزه و فرم فعال‌سازی لود شد و کد نامعتبر «کد فعال‌سازی پیدا نشد» را نشان داد. قفل انقضا/لغو/مهلت آفلاین واقعی بدون دستگاه منقضی/لغوشده قابل تست نبود.
- **اپ وب زنده (مرورگر):**
  - ناوبری هر ۵ بخش و میان‌برهای `data-goto` و زیرتب‌های محاسبه (خرید/فروش/سکه) و کیبورد Arrow/Home/End درست؛ ۳ پنل با `display:none` فعال/غیرفعال شدند.
  - فرم عددی: `۱۲۳٫۵` و `1,234.50` → `۱٬۲۳۴٫۵۰`، خالی/نامعتبر دست‌نخورده، خطای فیلد با `aria-invalid` و متن فارسی.
  - ماشین‌حساب‌ها: خرید ۵ گرم، بودجه ۱۰۰ میلیون (۳٫۴۶۹۳ گرم)، دست دوم ۱۰ گرم با ۵٪ کسری، تعویض ۵→۶ گرم، فروش ۱۰ گرم با ۱٪، آب‌شده ۱۰ گرم با ۳٪، سکه ۲ عددی با ارزش نظری و سربه‌سر — همه با خروجی درست؛ وزن صفر نتیجه را مخفی کرد.
  - نمودار: بازه‌های ۲۴ ساعت/۳ روز/۷ روز/همه با آمار و هشدار محدودیت درست؛ نشانگر معامله «خرید ۲ فروش ۱» برای تراکنش‌های تستی سبد؛ شبیه‌سازی ۱۰۰ میلیون خروجی کامل داد؛ جدول مقایسه بازده و کارت حباب درست و «حباب» در کارت‌های بازار/خرید/سکه دیده نشد.
  - سبد: افزودن سبد، خرید ۱۰ گرم با کارمزد، خرید ۵ گرم، فروش جزئی ۴ گرم با سود محقق‌شده، رد فروش بیش از موجودی، فاکتور و خروجی JSON/پشتیبان رمزگذاری‌شده (دانلود فایل‌ها انجام شد). قفل PIN در نسخه زنده **باگ داشت** (پایین).
  - هشدارها: ذخیره `v:2` و شلیک سه قاعده قیمت/حباب/سود با ثبت در سابقه؛ رویداد `offline` بنر خطای شبکه و رویداد `online` پاک‌شدن بنر و بازگشت نرخ را نشان داد.
  - طراحی/دسترس‌پذیری: تم روشن/تاریک/سیستم، دکمه هدر، `theme-color`، فونت ۱۶/۱۸/۲۰px، لندمارک‌ها/برچسب‌ها/`role=tablist` و `role=tabpanel`؛ در ۳۲۰px با فونت «خیلی بزرگ» و در ۸۲۰px (شبکه دوستونه و کاشی‌های سه‌ستونه) سرریز افقی صفر در همه بخش‌ها.
- **باگ پیدا شد و رفع/push شد (`87dfe94`):** فیلدهای PIN سبد (`#pf-pin-new` و `#pf-pin-unlock`) چون `inputmode="numeric"` داشتند توسط فرم عددی فاز ۱۰ به `۱٬۲۳۴` تبدیل می‌شدند و `setPortfolioPin` آن را رد می‌کرد (`رمز باید ۴ تا ۱۲ رقم باشد`) و باز کردن قفل هم ممکن نبود. رفع: حذف `type="password"` از انتخابگرهای فرم عددی در `app.js`/`input.js` و نرمال‌سازی PIN با `unfa` در `portfolio.js`؛ تست پیش‌فرض `phase10.test.mjs` گسترش یافت (تعداد تست‌ها همان ۹۹۴). بررسی محلی با PIN فارسی `۱۲۳۴` تنظیم قفل، خروج و ورود موفق بود. نسخه‌ها: `app.js?v=40`، `trial.js?v=18`، کش `goldyab-v67` (`styles.css?v=30` بدون تغییر).
- داده‌های موقت تست در `localStorage` و کوکی‌های تریال پس از تست به حالت اولیه برگردانده شدند.

### کارهای انجام‌نشده / در انتظار تأیید
- push رفع باگ فیلد PIN انجام شد (`87dfe94`؛ نسخه‌های `app.js?v=40`/`trial.js?v=18`/کش `goldyab-v67`)؛ CI `Test#23` و Pages `#1022` موفق و نسخه زنده با انتخابگر `:not([type="password"])`، `unfa` روی PIN و نسخه‌های جدید تأیید شد.
- push فاز ۱۰ انجام شد (`9ffee4f`) و CI Test/Pages موفق بود؛ نسخه زنده با `app.js?v=37`، `styles.css?v=28`، `trial.js?v=15`، کش `goldyab-v64`، شناسه‌های `page-home/page-market/page-calc/page-more`، `net-state` و `design-core.js` تأیید شد.
- پولیش کارت نمودار و مقایسه بازده push شد (`830276d`)؛ CI `Test#19` و Pages `#1014` موفق و نسخه زنده با `app.js?v=38`، `styles.css?v=29`، `trial.js?v=16`، کش `goldyab-v65`، جدول `yield-table` و کاشی‌های `stats-panel` تأیید شد.
- تنظیم چیدمان کارت آمار نمودار push شد (`315e7e9`): تاریخ «بازه واقعی» وسط‌چین با فاصله بین دو تاریخ (`stats-range-value` با `stats-date`/`stats-date-sep` و gap ۱۲px) و کاشی‌های «پوشش داده/افت جاری/حداکثر افت» وسط‌چین؛ نسخه‌ها `app.js?v=39`، `styles.css?v=30`، `trial.js?v=17` و کش `goldyab-v66`؛ CI `Test#21` و Pages `#1017` موفق و نسخه زنده تأیید شد.
- تست دستگاه واقعی/اندروید: TalkBack، لمس واقعی، بزرگ‌نمایی فونت سیستم، حالت آفلاین کامل و بازگشت اتصال در APK/TWA.
- تأیید فرضیات کسب‌وکار: پیش‌فرض ماندن تم تیره، سه‌حالته بودن اندازه متن (۱۶/۱۸/۲۰px) و ساختار پنج‌بخشی/زیرتب‌های محاسبه.

### ریسک‌ها
- تغییر چیدمان تب‌های قبلی (۶ تب به ۵ بخش با زیرتب محاسبه) ممکن است عادت کاربران فعلی را تغییر دهد؛ همه قابلیت‌ها و شناسه‌ها حفظ شده‌اند.
- در موبایل کوچک با فونت «خیلی بزرگ» برخی فرم‌ها طولانی‌تر می‌شوند ولی سرریز افقی ندارند؛ آزمایش روی دستگاه واقعی لازم است.
- `html_preview` آفلاین واقعی (قطع کامل شبکه/سرویس‌ورکر) را شبیه‌سازی نمی‌کند؛ تشخیص وضعیت آفلاین به `navigator.onLine` و خطای دریافت وابسته است.

---

## خلاصه فازهای ۳ تا ۱۲

| فاز | وضعیت | یادداشت |
| --- | --- | --- |
| ۳ · 1.3 | در انتظار تأیید | کد/تست محلی آماده، API روی هاست مستقر و HTTPS/DB/ingest واقعی و cron تأیید شد؛ ۱ روز از ۱۴ روز مقایسه موازی ثبت شد و PHP lint/CI و ادامه روزها باقی است |
| ۴ · 1.4 | در انتظار تأیید | کد/تست محلی آماده (۵۲ تست)؛ فایل‌های API، `trial.php` سخت‌شده و جدول `api_rate_limits` روی هاست مستقر و زنده تأیید شدند؛ بیلد CI هر دو APK کامل/تریال با اسرار واقعی، تأیید امضا/گواهی و badging موفق بود و artifactها دانلود شدند؛ تست دستگاه واقعی و تصمیم انتشار (ریسک هم‌شناسه بودن) باقی است |
| ۵ · 1.5 | در انتظار تأیید | کد/تست، استقرار سرویس/کلید خصوصی و بیلد APK کامل/تریال انجام شد؛ تست واقعی دستگاه باقی است |
| ۶ · 1.6 | در انتظار تأیید | کد/تست محلی آماده (۴۴۰ تست)؛ حباب در موتور اضافه شد و در کارت‌های اصلی/سکه نمایش داده نمی‌شود؛ نمایش آن فقط در کارت تحلیل «حباب سکه امامی» فاز ۸ اضافه شد؛ تست مرورگر/دستگاه باقی است |
| ۷ · 1.7 | انجام‌شده/روی main | کامیت `1e57001`؛ CI/Pages موفق؛ سبد محلی چندگانه/تراکنش/فاکتور/قفل/پشتیبان رمزگذاری‌شده اضافه شد؛ تست دستگاه باقی است |
| ۸ · 1.8 | انجام‌شده/روی main | کامیت `e3e371f`؛ CI/Pages موفق؛ نمودار شمسی چندبازه/شکاف/افت/نقاط معامله/مقایسه بازده/شبیه‌سازی/حباب اضافه شد؛ تست دستگاه باقی است |
| ۹ · 1.9 | روی main / در انتظار تست دستگاه | کامیت `9c40b45`؛ CI/Pages موفق (۸۷۳ تست)؛ هشدار قیمت/درصد/حباب/سود، ساعات سکوت، سابقه، همگام‌سازی v2، JobScheduler/ویجت اضافه شد؛ بیلد APK و تست دستگاه واقعی (شبکه/باتری/بازگشت اتصال/ویجت) باقی است |
| ۱۰ · 1.10 | روی main / در انتظار تست دستگاه | کامیت‌های `9ffee4f`، پولیش `830276d`، وسط‌چینی `315e7e9` و رفع باگ PIN `87dfe94`؛ CI/Pages موفق (۹۹۴ تست)؛ ناوبری پنج‌بخشی، تم روشن/تاریک/سیستم، اندازه متن، فرم عددی، دسترس‌پذیری، واکنش‌گرایی و پولیش کارت نمودار/مقایسه بازده اضافه شد؛ تست زنده انجام شد و باگ فرمت‌شدن فیلد PIN سبد پیدا و رفع شد (`app.js?v=40`/`trial.js?v=18`/کش `goldyab-v67`)؛ تست دستگاه واقعی باقی است |
| ۱۱ · 1.11 | شروع نشده | نیازمند فاز ۳/۵ |
| ۱۲ · 2.0 | شروع نشده | فاز پایانی |

### قدم بعدی پیشنهادی
- برای بستن فاز ۳: ادامه اجرای روزانه ابزار مقایسه تا ۱۴ روز پیوسته (`ready=true`)، پایش cron/`ingest_runs` و اجرای `php -l`/CI پس از push؛ سپس تصمیم درباره اتصال اپ و قطع مسیر قبلی.
- برای بستن فاز ۴: تست APKهای ساخته‌شده روی دستگاه/شبیه‌ساز Android و تصمیم درباره رفع ریسک هم‌شناسه بودن APK کامل/تریال/انتشار نسخه جدید؛ بیلد CI و تأیید امضا انجام شد.
- برای بستن فاز ۵: تست واقعی دستگاه برای قطع شبکه در مهلت آفلاین، انقضا، تمدید، لغو، انتقال دستگاه و خروجی داده شخصی پس از قفل.
- برای بستن فاز ۶: تأیید فرضیات کسب‌وکار، تصمیم درباره نمایش حباب، سپس push/CI، بررسی رابط در مرورگر/دستگاه و در صورت نیاز بیلد APK.
- برای بستن فاز ۷: تست مرورگر/دستگاه تب «دارایی» (خرید/فروش جزئی/انتقال/هزینه/فاکتور/قفل/پشتیبان و بازیابی)، تأیید فرضیات میانگین موزون و هزینه‌ها، سپس push/CI.
- برای بستن فاز ۸: تست مرورگر/دستگاه بازه‌ها/نمودار/نقاط معامله/مقایسه بازده/شبیه‌سازی/حباب، تأیید فرضیات محدودیت تاریخچه/هزینه‌ها/حباب، سپس push/CI.
- برای بستن فاز ۹: تأیید فرضیات هشدار درصد ۲۴ ساعته/حباب/سود/ساعات سکوت، تست مرورگر/دستگاه اعلان و سابقه، بیلد APK جدید و تست دستگاه واقعی (قطع شبکه، محدودیت باتری/Doze، بازگشت اتصال، ویجت و اعلان پس‌زمینه).
- برای بستن فاز ۱۰: تأیید فرضیات تم پیش‌فرض تیره/سه اندازه متن/ناوبری پنج‌بخشی و تست دستگاه واقعی (TalkBack، لمس، آفلاین کامل)؛ push/CI و بررسی نسخه زنده انجام شد.
