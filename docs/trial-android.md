# تریال، APK و بخش اندروید (نسخه 1.0.18)

## نسخه آزمایشی ۳ روزه (وب و APK)

### اجزای وب (فاز ۵)
- `trial.html` آینه `index.html` است و تفاوت‌های عمدی آن: CSP با اجازه `https://amin.ovh`، لینک `trial-manifest.json`، لینک `trial.css?v=2`، کلاس body `loading trial-checking`، اسکریپت `trial.js?v=10` (به‌جای `app.js`).
- `trial.js` قبل از import کردن `app.js?v=32` وضعیت مجوز امضاشده را بررسی می‌کند؛ در صورت انقضا، لغو، پایان مهلت آفلاین، برگشت ساعت یا تعویض دستگاه، صفحه قفل `trial-lock` جایگزین body می‌شود و `app.js` بارگذاری نمی‌شود. در همه حالت‌های قفل بخش «مشاهده و خروجی داده‌های من» (نمایش JSON، دانلود فایل، کپی) فعال است.
- `license-core.js` منطق خالص دارد: تأیید امضای RSA/SHA-256 توکن `gl1.<payload>.<sig>`، اعتبارسنجی claims، `sub=sha256(deviceId)`، ارزیابی سقف `exp` و مهلت آفلاین `iat+graceMs` با زمان امضاشده سرور، تشخیص برگشت ساعت بیش از ۱۰ دقیقه، ادغام رکورد در سه محل و ساخت خروجی داده شخصی.
- `trial-core.js` همچنان منطق تریال قدیمی/مهاجرت را نگه می‌دارد: `TRIAL_MS = 3 days`، رکورد `{v,start,last}`، قفل در ۷۲ ساعت یا برگشت ساعت بیش از ۱۰ دقیقه، ادغام رکوردها.
- رکورد مجوز امضاشده (`{v:1, token, clock}` یا `{v:1, revoked:true, at}`) و شناسه دستگاه در سه جای مرورگر نگه داشته می‌شوند: `localStorage` (`goldyab.license.v1` / `goldyab.trial.did`)، کوکی (`goldyab_license` / `goldyab_did`) و IndexedDB (`goldyab-trial`). رکورد تریال قدیمی (`goldyab.trial.v1`/`goldyab_trial`) تا اولین همگام‌سازی موفق به‌عنوان fallback آفلاین پذیرفته می‌شود.
- در صورت نبود رکورد معتبر و عدم پاسخ سرور، صفحه «برای فعال‌سازی به اینترنت نیاز است» با دکمه بررسی دوباره و دسترسی کامل به داده‌های شخصی نمایش داده می‌شود.
- `syncNativeNow` زمان مؤثر `min(exp, iat+graceMs)` و پرچم `locked=1/0` را با `goldyab://trial?expires=...&locked=...` به `TrialSyncActivity` می‌فرستد (برای توقف هشدارهای پس‌زمینه در تریال/لغو/انقضا).

### سرور مجوز و تریال
- `server/trial.php` قدیمی (مسیر عملیاتی `https://amin.ovh/goldyab/trial.php`) برای سازگاری دست‌نخورده باقی مانده است؛ در فاز ۴ متد/سقف بدنه/هدر امنیتی/rate-limit گرفت اما فاقد امضا/اشتراک است.
- سرویس جدید فاز ۵: `server/license.php` (پیشنهاد مسیر `https://amin.ovh/goldyab/license.php`) + `server/license-lib.php` + CLI `server/license-admin.php` + تست `server/license-pure-test.php`. راهنمای کامل در `server/license-README.md`.
- ورودی‌ها: `id` هگز ۸ تا ۶۴ کاراکتری (در APK تریال از `ANDROID_ID` در fragment `#did=...`؛ در مرورگر شناسه تصادفی پایدار در سه محل) و `age` اختیاری فقط برای مهاجرت تریال قدیمی.
- فقط POST/OPTIONS، سقف بدنه ۴ کیلوبایت، rate limit ۶۰/دقیقه بر پایه IP هش‌شده (`REMOTE_ADDR`)، CORS محدود، هدرهای امنیتی و no-store؛ کلید خصوصی RSA فقط بیرون از `public_html`/محیط سرور و کلید عمومی در `config.js`.
- اکشن‌ها: `status` (اشتراک متصل یا تریال ۳ روزه + توکن تازه)، `activate` (کد فعال‌سازی، خطای ۴۰۹ `device_mismatch` اگر دستگاه دیگری متصل باشد)، `transfer` (کد فعال‌سازی + کد انتقال یک‌بارمصرف صادرشده با CLI).
- CLI مدیریت: `create --days=N`، `list`، `show <id>`، `renew <id> --days=N`، `revoke <id>`، `transfer <id> --hours=24`؛ کد فعال‌سازی فقط هش‌شده ذخیره و رویدادها در `license_events` ثبت می‌شوند.
- تریال/اشتراک قدیمی سرور SQLite همچنان با `TRIAL_DB` یا بیرون از `DOCUMENT_ROOT` کار می‌کند؛ جداول `trial`، `licenses`، `license_events`، `license_rate` به‌صورت خودکار ساخته می‌شوند.

### ریسک‌های فعلی تریال/اشتراک
- APK کامل عمومی است و همان package ID (`com.kevinmehr.goldyab`) را دارد؛ نصب APK کامل روی تریال، محدودیت را برمی‌دارد و کسی می‌تواند مستقیم نسخه کامل را نصب کند. پوسته کامل `index.html` عمداً فاقد قفل اشتراک ماند.
- `TrialSyncActivity` در Manifest با `exported="true"` و اسکیم `goldyab://trial` است؛ برنامه دیگر می‌تواند `expires`/`locked` محلی native را تغییر دهد (قفل اصلی وب با مجوز امضاشده و همگام‌سازی سرور است).
- امنیت کلاینت در برابر پاک‌کردن هم‌زمان سه محل ذخیره/دست‌کاری ریشه‌دار کامل نیست؛ در مرورگر شناسه دستگاه جدید تریال تازه می‌دهد (در اندروید `#did` پایدارتر است). لغو/تمدید آفلاین تا پایان مهلت آفلاین اعمال نمی‌شود (پیش‌فرض ۲۴ ساعت تریال/۷۲ ساعت اشتراک).
- **رفع‌شده در کد فاز ۵ (نیازمند استقرار سرور و بیلد APK):** سرویس مجوز امضاشده/CLI/انتقال دستگاه/خروجی داده شخصی؛ فعلاً روی هاست مستقر نشده و `trial.html` منتشرشده هنوز از مسیر قدیمی استفاده می‌کند.
- **رفع‌شده در فاز ۱:** `scripts/mk-trial.mjs` در مخزن است، از ریشه پروژه `trial.html` را می‌سازد، `--check` برای بررسی همگامی دارد و `repo.test.mjs` یکسان بودن خروجی ژنراتور با `trial.html` را در CI چک می‌کند.

## APK و ساخت

- پوسته: Bubblewrap / Trusted Web Activity. دو فایل در `apk/`:
  - `apk/goldyab-v18.apk` (کامل، startUrl به `index.html`)
  - `apk/goldyab-trial-v18.apk` (تریال، startUrl به `trial.html` با پارامتر `trial=1`)
- هر دو APK از نظر اندازه یکسان ولی از نظر محتوا/هش متفاوت‌اند (SHA-256 جدا). package ID یکسان است.
- ورک‌فلوهای `.github/workflows/build-apk.yml` و `build-trial-apk.yml` فقط `workflow_dispatch` و با `permissions: contents: read` هستند: نصب Android SDK/Java 17/Bubblewrap، بررسی هماهنگی نسخه/packageId با `node scripts/check-release.mjs`، آماده‌سازی keystore از Secrets الزامی (`ANDROID_KEYSTORE_B64` و `ANDROID_KEYSTORE_PASSWORD`؛ بدون آن‌ها بیلد fail می‌شود و هیچ کلید bootstrap ساخته/آپلود نمی‌شود)، `bubblewrap update --skipVersionUpgrade`، غیرفعال‌کردن minify، اجرای `twa/install_native_updater.py` و `bubblewrap build --skipPwaValidation`؛ سپس بررسی امضای APK با `apksigner verify --print-certs` در برابر `ANDROID_EXPECTED_CERT_SHA256`، بررسی `aapt dump badging` در برابر نسخه مورد انتظار و تولید `.apk.sha256`؛ خروجی به‌عنوان artifact آپلود می‌شود (انتشار Release دستی/جدا است).
- `twa/install_native_updater.py` به Manifest مجوزهای `INTERNET`، `REQUEST_INSTALL_PACKAGES`، `POST_NOTIFICATIONS`، `RECEIVE_BOOT_COMPLETED` را اضافه می‌کند و Activityهای `UpdateActivity`، `AlertSyncActivity`، `TrialSyncActivity`، `UpdateInstallActivity`، سرویس `PriceAlertJobService` و receiver `UpdateReplacedReceiver` را تزریق می‌کند. همچنین splash بومی را خالی/شفاف می‌کند تا اینتروی وب مستقیم دیده شود و در `LauncherActivity` زمان‌بندی هشدارها و تزریق `did` تریال را اضافه می‌کند.
- نسخه‌های فعلی کش/وب پس از فازهای ۱ تا ۵: `goldyab-v59`، `app.js?v=32`، `engine.js?v=10`، `trial.js?v=10`، `trial.css?v=2`، `styles.css?v=25`.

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
- اندروید: `AlertSyncActivity` تنظیمات و `fired` را از طریق `goldyab://alerts?data=...` دریافت و `PriceAlertJobService` را با `JobScheduler` زمان‌بندی می‌کند (تقریباً هر ۱۵ دقیقه و بعد از بوت). سرویس با `HttpURLConnection` نرخ می‌گیرد و اعلان می‌سازد؛ در صورت انقضا یا قفل مجوز (`TrialSyncActivity.isExpired` با `expires` و `locked`) متوقف می‌شود. کد فاز ۵ `locked=1/0` را هم می‌پذیرد (نیازمند بیلد APK).
- **رفع‌شده در کد فاز ۳ (نیازمند بازسازی APK):** `PriceAlertJobService` و `Freshness.java` اضافه/به‌روز شدند تا مثل وب ابتدا `data/rates.json` اصلی و سپس پشتیبان‌های الف/ب را با همان بازه‌های مجاز و قواعد تازگی بخوانند. انتخاب منبع با پنجره ۱۲ ساعته و هشدار فقط با تازگی ۶۰ دقیقه (`MAX_FUTURE_MS` = ۱۰ دقیقه) است؛ نرخ نامعتبر/کهنه نه جایگزین می‌شود و نه هشدار می‌سازد. APK منتشرشده فعلی (1.0.18/build 18) هنوز این کد را ندارد و بازسازی/انتشار APK نیازمند درخواست صریح است.
- فاز ۹: وب و بومی هر دو چهار نوع هشدار قیمت گرم ۱۸/سکه، درصد ۲۴ ساعته گرم ۱۸، حباب سکه امامی و سود سبد فعال را پشتیبانی می‌کنند؛ ساعات سکوت به وقت تهران (`+03:30`) در هر دو اعمال می‌شود و سابقه وب ۵۰ رویداد/سابقه بومی ۲۰ رویداد است. payload نسخه ۲ شامل `pct`/`bubble`/`profit`/`quiet`/`portfolio` است؛ `AlertSyncActivity` نسخه ۱ و ۲ و ورودی JSON خام یا Base64 را می‌پذیرد و با تغییر هر آستانه فقط `fired` همان قاعده را پاک می‌کند. `PriceAlertJobService` با JobScheduler پایدار/شبکه‌محور/backoff و retry اجرا می‌شود و ویجت `GoldWidgetProvider` (چیدمان `goldyab_widget.xml` و provider info `gold_widget_info.xml`) آخرین قیمت‌ها و آخرین هشدار را نشان می‌دهد؛ نصب‌کننده این منابع و receiver را به پروژه Bubblewrap تزریق می‌کند.
- محدودیت‌های شناخته‌شده اندروید: زمان دقیق JobScheduler به Doze/باتری وابسته است؛ اعلان‌ها نیازمند مجوز POST_NOTIFICATIONS در اندروید ۱۳+ هستند؛ تست روی دستگاه واقعی (قطع شبکه، محدودیت باتری/Doze، بازگشت اتصال، ویجت و اعلان پس‌زمینه) هنوز در مخزن ثبت نشده است.
