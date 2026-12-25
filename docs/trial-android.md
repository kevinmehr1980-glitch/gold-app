# تریال، APK و بخش اندروید (نسخه 1.0.18)

## نسخه آزمایشی ۳ روزه (وب و APK)

### اجزای وب
- `trial.html` آینه `index.html` است و تفاوت‌های عمدی آن: CSP با اجازه `https://amin.ovh`، لینک `trial-manifest.json`، لینک `trial.css?v=1`، کلاس body `loading trial-checking`، اسکریپت `trial.js?v=9` (به‌جای `app.js`).
- `trial.js` قبل از import کردن `app.js?v=32` بررسی می‌کند که تریال منقضی نشده باشد؛ در صورت انقضا صفحه قفل `trial-lock` جایگزین body می‌شود و دیگر `app.js` بارگذاری نمی‌شود.
- `trial-core.js` منطق خالص دارد: `TRIAL_MS = 3 days`، `CLOCK_TOLERANCE_MS = 10min`، رکورد `{v,start,last}`، قفل در ۷۲ ساعت یا برگشت ساعت بیش از ۱۰ دقیقه، ادغام رکوردها (قدیمی‌ترین شروع و جدیدترین بازدید).
- رکورد در سه جای مرورگر نگه داشته می‌شود: `localStorage` (`goldyab.trial.v1`)، کوکی (`goldyab_trial`، Max-Age 10 سال) و IndexedDB (`goldyab-trial`) و سپس با رکورد سرور ادغام می‌شود.
- اگر دستگاه شناسه داشته باشد و نه سرور پاسخ دهد و نه رکورد محلی باشد، صفحه «برای فعال‌سازی ... اینترنت را وصل کنید» نمایش داده می‌شود؛ اگر رکورد محلی باشد، آفلاین ادامه می‌یابد.
- `syncNative` زمان انقضا را با `goldyab://trial?expires=...` به `TrialSyncActivity` می‌فرستد (برای توقف هشدارهای پس‌زمینه در تریال).

### سرور تریال
- فایل منبع: `server/trial.php` (مسیر عملیاتی `https://amin.ovh/goldyab/trial.php`). این فایل با SQLite کار می‌کند (نه MariaDB) و فایل دیتابیس از `TRIAL_DB` یا بیرون از `DOCUMENT_ROOT` خوانده می‌شود.
- ورودی: `id` هگز ۸ تا ۶۴ کاراکتری (از `ANDROID_ID` در APK تریال که در fragment نشانی `#did=...` قرار می‌گیرد) و `age` اختیاری (میلی‌ثانیه تا یک سال) که فقط در درج اول برای تخمین شروع استفاده می‌شود.
- ذخیره شناسه به‌صورت hash SHA-256؛ پاسخ JSON `{start, now}` با زمان سرور است تا اختلاف ساعت دستگاه اصلاح شود.
- CORS فقط برای `https://kevinmehr1980-glitch.github.io`؛ `Cache-Control: no-store`؛ بدون احراز هویت، محدودیت نرخ درخواست، پشتیبان‌گیری یا migration در مخزن.

### ریسک‌های فعلی تریال (ثبت‌شده برای فازهای ۴/۵)
- APK کامل عمومی است و همان package ID (`com.kevinmehr.goldyab`) را دارد؛ نصب APK کامل روی تریال، محدودیت را برمی‌دارد و کسی می‌تواند مستقیم نسخه کامل را نصب کند.
- `TrialSyncActivity` در Manifest با `exported="true"` و اسکیم `goldyab://trial` است؛ برنامه دیگر می‌تواند زمان انقضای native را تغییر دهد (هرچند قفل اصلی وب سمت کلاینت است).
- `server/trial.php` ورودی `age` اولیه را از کلاینت می‌پذیرد؛ در فاز ۴ متد/سقف بدنه/هدرهای امنیتی/rate-limit SQLite (۶۰ درخواست در دقیقه بر پایه IP هش‌شده) اضافه شد، ولی همچنان احراز هویت قوی ندارد و شناسه دستگاه با پاک‌کردن داده/تغییر دستگاه قابل دور زدن است و سرویس‌دهی آن دستی و خارج از CI است (این تغییرات هنوز روی هاست مستقر نشده‌اند).
- ریست بودن سه محل ذخیره در مرورگر/APK همگی سمت کلاینت و قابل دست‌کاری است؛ فقط بخشی از سنجش زمان به سرور وابسته است.
- **رفع‌شده در فاز ۱:** `scripts/mk-trial.mjs` در مخزن است، از ریشه پروژه `trial.html` را می‌سازد، `--check` برای بررسی همگامی دارد و `repo.test.mjs` یکسان بودن خروجی ژنراتور با `trial.html` را در CI چک می‌کند.

## APK و ساخت

- پوسته: Bubblewrap / Trusted Web Activity. دو فایل در `apk/`:
  - `apk/goldyab-v18.apk` (کامل، startUrl به `index.html`)
  - `apk/goldyab-trial-v18.apk` (تریال، startUrl به `trial.html` با پارامتر `trial=1`)
- هر دو APK از نظر اندازه یکسان ولی از نظر محتوا/هش متفاوت‌اند (SHA-256 جدا). package ID یکسان است.
- ورک‌فلوهای `.github/workflows/build-apk.yml` و `build-trial-apk.yml` فقط `workflow_dispatch` و با `permissions: contents: read` هستند: نصب Android SDK/Java 17/Bubblewrap، بررسی هماهنگی نسخه/packageId با `node scripts/check-release.mjs`، آماده‌سازی keystore از Secrets الزامی (`ANDROID_KEYSTORE_B64` و `ANDROID_KEYSTORE_PASSWORD`؛ بدون آن‌ها بیلد fail می‌شود و هیچ کلید bootstrap ساخته/آپلود نمی‌شود)، `bubblewrap update --skipVersionUpgrade`، غیرفعال‌کردن minify، اجرای `twa/install_native_updater.py` و `bubblewrap build --skipPwaValidation`؛ سپس بررسی امضای APK با `apksigner verify --print-certs` در برابر `ANDROID_EXPECTED_CERT_SHA256`، بررسی `aapt dump badging` در برابر نسخه مورد انتظار و تولید `.apk.sha256`؛ خروجی به‌عنوان artifact آپلود می‌شود (انتشار Release دستی/جدا است).
- `twa/install_native_updater.py` به Manifest مجوزهای `INTERNET`، `REQUEST_INSTALL_PACKAGES`، `POST_NOTIFICATIONS`، `RECEIVE_BOOT_COMPLETED` را اضافه می‌کند و Activityهای `UpdateActivity`، `AlertSyncActivity`، `TrialSyncActivity`، `UpdateInstallActivity`، سرویس `PriceAlertJobService` و receiver `UpdateReplacedReceiver` را تزریق می‌کند. همچنین splash بومی را خالی/شفاف می‌کند تا اینتروی وب مستقیم دیده شود و در `LauncherActivity` زمان‌بندی هشدارها و تزریق `did` تریال را اضافه می‌کند.
- نسخه‌های فعلی کش/وب پس از فازهای ۱ تا ۴: `goldyab-v58`، `app.js?v=32`، `engine.js?v=10`، `trial.js?v=9`، `styles.css?v=25`.

- `UpdateActivity` (سخت‌شده در کد فاز ۴؛ نیازمند بیلد APK):
  - فقط URLهای `https` با دامنه‌های مجاز (GitHub Releases همین مخزن، آینه `/gold-app/apk/` روی GitHub Pages و `raw.githubusercontent.com/.../main/apk/`) را می‌پذیرد، credential/پورت غیر ۴۴۳/path با `..` را رد می‌کند و پسوند `.apk` را الزامی می‌کند.
  - هر redirect فقط به میزبان‌های مجاز (همان میزبان‌ها + `objects.githubusercontent.com` / `release-assets.githubusercontent.com`) دنبال می‌شود؛ در غیر این صورت دانلود لغو می‌شود.
  - دانلود با `HttpURLConnection`، سقف ۶۰ مگابایت، الزام SHA-256 معتبر ۶۴ رقمی hex پیش از شروع دانلود و تطبیق اجباری هش پس از دانلود (بدون گزینه اختیاری).
  - پیش از نصب، `verifyDownloadedApk` با `getPackageArchiveInfo` بررسی می‌کند packageId همان `com.kevinmehr.goldyab` و versionCode بالاتر از نسخه نصب‌شده باشد.
  - نصب با `PackageInstaller` و بسته‌شدن/بازگشایی خودکار با `UpdateInstallActivity` (اکنون در Manifest `exported="false"` و برنامه با `android:usesCleartextTraffic="false"`)؛ امضای ثابت PackageInstaller مانع نصب APK با امضای دیگر می‌شود.
  - Activity همچنان برای deep-link وب exported است؛ امنیت با allowlist URL/هش/package/version و امضای PackageInstaller تأمین می‌شود.
- `update.js` و `update-core.js` در وب (فاز ۴): بررسی `RELEASE_API` (GitHub Releases latest) و اعتبارسنجی با `verifyReleaseUpdate`: فقط release پایدار با تگ `apk-vN`، دقیقاً دارایی `goldyab-vN.apk`، URL مجاز، digest معتبر `sha256:` و بدون دارایی تکراری؛ در تریال (`/trial.html`) بررسی نسخه پنهان می‌شود تا نسخه کامل به کاربر تریال پیشنهاد نشود. APK تریال هرگز پیشنهاد نمی‌شود و در صورت نقص اطلاعات امنیتی، بنر به‌روزرسانی نمایش داده نمی‌شود.

## هشدارهای پس‌زمینه و همگام‌سازی native

- وب: `alerts.js` آستانه‌های گرم ۱۸/سکه امامی را در `localStorage` نگه می‌دارد و هنگام دریافت نرخ در حالت باز بودن فقط با قیمت معتبر و تازه‌تر از ۶۰ دقیقه (`ALERT_MAX_AGE_MS` در `freshness-core.js`) بررسی می‌کند؛ نرخ کهنه هشدار نمی‌سازد و وضعیت `fired` را پاک نمی‌کند. اعلان با `Notification`/Service Worker در مرورگر (نیاز به اجازه) و در اپ به native واگذار می‌شود.
- اندروید: `AlertSyncActivity` تنظیمات و `fired` را از طریق `goldyab://alerts?data=...` دریافت و `PriceAlertJobService` را با `JobScheduler` زمان‌بندی می‌کند (تقریباً هر ۱۵ دقیقه و بعد از بوت). سرویس با `HttpURLConnection` نرخ می‌گیرد و اعلان می‌سازد؛ در صورت انقضای تریال (`TrialSyncActivity.isExpired`) متوقف می‌شود.
- **رفع‌شده در کد فاز ۳ (نیازمند بازسازی APK):** `PriceAlertJobService` و `Freshness.java` اضافه/به‌روز شدند تا مثل وب ابتدا `data/rates.json` اصلی و سپس پشتیبان‌های الف/ب را با همان بازه‌های مجاز و قواعد تازگی بخوانند. انتخاب منبع با پنجره ۱۲ ساعته و هشدار فقط با تازگی ۶۰ دقیقه (`MAX_FUTURE_MS` = ۱۰ دقیقه) است؛ نرخ نامعتبر/کهنه نه جایگزین می‌شود و نه هشدار می‌سازد. APK منتشرشده فعلی (1.0.18/build 18) هنوز این کد را ندارد و بازسازی/انتشار APK نیازمند درخواست صریح است.
- محدودیت‌های شناخته‌شده اندروید: زمان دقیق JobScheduler به Doze/باتری وابسته است؛ اعلان‌ها نیازمند مجوز POST_NOTIFICATIONS در اندروید ۱۳+ هستند؛ تست روی دستگاه واقعی هنوز در مخزن ثبت نشده است.
