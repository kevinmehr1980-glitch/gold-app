# مشخصات فاز ۴ — کنترل دسترسی، اعتبارسنجی، محدودیت درخواست، CSP، اسرار، مجوزها و انتشار (نسخه 1.4)

## هدف

سخت‌سازی امنیتی مسیرهای وب، API، به‌روزرسان بومی و ساخت/انتشار APK به‌گونه‌ای که به‌روزرسانی فاقد تأیید رد شود، درخواست‌های عمومی محدود شوند، اسرار و کلیدهای امضا در مخزن یا artifact قرار نگیرند و هر تغییر حساس قابل بازبینی و تست باشد. نسخه APK فعلی (1.0.18 / build 18) تغییر نمی‌کند و بیلد/انتشار جدید بدون درخواست صریح انجام نمی‌شود.

## محدوده

### ۱. اعتبارسنجی به‌روزرسانی وب و بومی
- `update-core.js` (منطق خالص و قابل تست):
  - اعتبارسنجی سخت‌گیرانه اثر انگشت SHA-256 (`sha256:<64 hex>` یا 64 hex) و رد نبودن/کوتاه‌بودن/کاراکتر نامعتبر.
  - فهرست مجاز URLهای APK: فقط HTTPS، بدون userinfo/پورت غیر ۴۴۳، فقط مسیرهای رسمی مخزن روی `github.com`، `raw.githubusercontent.com` و `kevinmehr1980-glitch.github.io` و پسوند `.apk`.
  - انتخاب دارایی به‌روزرسانی: تگ فقط `apk-v<build>`، نام دارایی دقیقاً `goldyab-v<build>.apk`، build بزرگ‌تر از نصب‌شده، الزام digest معتبر SHA-256 و URL مجاز؛ هر نقصی باعث رد به‌روزرسانی می‌شود.
- `update.js`: فقط از نتیجه معتبر `update-core.js` بنر/لینک به‌روزرسانی نشان می‌دهد؛ دارایی بدون digest معتبر یا URL غیرمجاز هرگز پیشنهاد نمی‌شود. برای APK در پوسته اندروید، digest معتبر به‌صورت پارامتر `sha` به `UpdateActivity` داده می‌شود.
- `twa/native/UpdateActivity.java`:
  - الزام `sha` ۶۴ رقمی hex قبل از شروع دانلود؛ نبود/نامعتبر بودن → رد فوری.
  - سخت‌گیری URL اولیه (HTTPS، بدون credential/پورت غیرمجاز، host/path/پسوند مجاز) و اعتبارسنجی هر redirect با فهرست hostهای HTTPS مجاز (GitHub/GitHubusercontent/Pages) و محدودیت تعداد redirect.
  - بررسی الزامی SHA-256 فایل دانلودشده (نه اختیاری)، بررسی جعبه‌ای بودن APK، بررسی packageName برابر `com.kevinmehr.goldyab` و versionCode بزرگ‌تر از نسخه نصب‌شده پیش از نصب.
  - نصب همچنان با `PackageInstaller` و امضای ناشر توسط سیستم‌اندروید کنترل می‌شود.
- `twa/install_native_updater.py`: `UpdateInstallActivity` با `exported="false"`؛ افزودن `android:usesCleartextTraffic="false"` به application؛ حفظ Activityهای لازم برای deep-linkهای `goldyab://update|alerts|trial` با اعتبارسنجی ورودی.

### ۲. سخت‌سازی API و نقطه تریال
- `server/api/schema.sql`: جدول `api_rate_limits` برای پنجره ثانیه‌ای شمارش درخواست.
- `server/api/lib/bootstrap.php`:
  - `goldyab_rate_limit($scope, $limit, $window)` با کلید هش‌شده `REMOTE_ADDR` (نه اعتماد به هدرهای جعلی X-Forwarded-For)، upsert اتمی، پاکسازی دوره‌ای رکوردهای قدیمی، پاسخ `429 {"error":"rate_limited"}` با `Retry-After`؛ در خطای DB با ثبت لاگ امن رفتار fail-open دارد تا سرویس از کار نیفتد.
  - تنظیم اختیاری `rate_limit_per_min` / `GOLDYAB_RATE_LIMIT_PER_MIN` (پیش‌فرض ۱۲۰).
  - هدرهای امنیتی پاسخ JSON: `X-Content-Type-Options: nosniff`، `X-Frame-Options: DENY`، `Referrer-Policy: no-referrer`، `Permissions-Policy` محدود، `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`.
  - CORS فقط originهای allowlist؛ بدون `*`.
- `v1/rates.php`، `v1/history.php`، `v1/health.php`: اعمال rate limit پیش از پردازش؛ حفظ `GET`/`OPTIONS` فقط و خطاهای ثابت.
- `server/trial.php`: فقط POST (OPTIONS پاسخ ۲۰۴، سایر متدها ۴۰۵)، محدودیت اندازه بدنه (`Content-Length` حداکثر ۴ کیلوبایت)، اعتبارسنجی id و age، هدرهای امنیتی و rate limit ساده SQLite بر پایه IP هش‌شده (پیش‌فرض ۶۰ درخواست در دقیقه).

### ۳. CSP، کش و اسرار
- CSP در `index.html` و `trial.html` (تولیدشده): بدون `unsafe-inline`/`unsafe-eval`/wildcard، `script-src 'self'`، `object-src 'none'`، `base-uri 'none'`، `form-action 'none'`، `frame-src 'none'`، `frame-ancestors` در سطح پاسخ‌های API؛ در تریال فقط افزودن `https://amin.ovh` به `connect-src` مجاز است.
- `sw.js`: فقط GET هم‌مبدأ کش می‌شود، پاسخ‌های غیر `basic` کش نمی‌شوند، `config.js` همیشه شبکه‌اول با fallback کش است؛ افزودن `update-core.js` به `MODULES` و افزایش کش به `goldyab-v58`.
- `.gitignore`: گسترش برای فایل‌های کلید/کیستور/تنظیمات/env/دیتابیس/لاگ؛ `config.example.php` فقط مقدار نمونه دارد.
- تست اسرار: نبود کلید خصوصی/توکن/رمز واقعی در فایل‌های متنی مخزن و نبود `goldyab-api-config.php` در مسیر عمومی.

### ۴. ساخت و انتشار APK
- `.github/workflows/build-apk.yml` و `build-trial-apk.yml`:
  - `permissions: contents: read` در سطح workflow.
  - الزام وجود `ANDROID_KEYSTORE_B64`، `ANDROID_KEYSTORE_PASSWORD` و `ANDROID_EXPECTED_CERT_SHA256`؛ حذف کامل ساخت خودکار کلید (bootstrap) و حذف artifact کلید/رمز.
  - بررسی هماهنگی نسخه/build/packageId/host با `scripts/check-release.mjs` پیش از بیلد.
  - پس از بیلد: تأیید امضای APK با `apksigner verify --print-certs` و تطبیق اثر انگشت گواهی با secret، بررسی package/version با `aapt dump badging`، تولید فایل `.apk.sha256` و آپلود همراه APK.
- `scripts/check-release.mjs`: بررسی خالص و قابل تست هماهنگی `config.js`، مانیفست کامل و تریال (`packageId`، host، نسخه، build، startUrl، signingKey alias) و خروج غیرصفر در عدم تطابق.

## خارج از محدوده

- تغییر package ID تریال/کامل (نیازمند بیلد و تصمیم جدا؛ ریسک هم‌شناسه بودن در مستندات ثبت می‌شود).
- انتشار APK جدید، تغییر کلید امضا، تغییر نسخه 1.0.18/build 18 یا آپلود روی GitHub Releases.
- استقرار تغییرات فاز ۴ روی هاست یا اعمال جدول جدید DB روی سرور عملیاتی (نیازمند تأیید صریح؛ تغییرات schema مستند می‌شوند).
- پنل مدیریت، احراز هویت کاربران/نقش‌ها (فاز ۱۱) و محدودیت درخواست توزیع‌شده با Redis.

## رفتار مورد انتظار

1. هر به‌روزرسانی بدون digest معتبر SHA-256 یا با URL خارج از allowlist رد می‌شود؛ لینک/بنی برای آن نمایش داده نمی‌شود.
2. APK دانلودشده با digest نامطابق، package اشتباه یا versionCode غیربالاتر نصب نمی‌شود.
3. درخواست بیش از حد مجاز به endpointهای عمومی API پاسخ ۴۲۹ با `Retry-After` می‌گیرد؛ درخواست‌های مجاز رفتار قبلی را دارند.
4. پاسخ‌های API هدرهای امنیتی و CORS محدود دارند؛ lib/tests از وب مسدود می‌مانند.
5. بیلد APK بدون اسرار امضای معتبر یا با عدم تطابق نسخه/package شکست می‌خورد و هیچ artifact کلید/رمز تولید نمی‌کند.
6. تست‌های قبلی پاس بمانند و تست‌های دفاعی جدید با داده ساختگی اجرا شوند.

## معیار پذیرش

- `phase4.test.mjs` جدید: تست‌های خالص اعتبارسنجی digest/URL/انتخاب دارایی با داده ساختگی (شامل موارد حمله: http، host جعلی، userinfo، پورت، path traversal، digest خالی/کوتاه/غیرhex، asset تریال/نسخه اشتباه)، تست‌های contract برای CSP، sw، API rate limit/headers/CORS، trial.php، workflowها، install_native_updater و Java؛ اسکن اسرار.
- همه تست‌های Node قبلی + جدید پاس؛ `node scripts/mk-trial.mjs --check` پاس؛ CI شامل `phase4.test.mjs` و `scripts/check-release.mjs` باشد.
- مستندات و `docs/progress.md` به‌روزرسانی شوند؛ موارد وابسته به سرور/بیلد واقعی در «در انتظار تأیید» ثبت شوند.
