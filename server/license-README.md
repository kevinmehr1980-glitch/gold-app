# سرویس مجوز و اشتراک طلایاب (فاز ۵)

این سرویس دوره آزمایشی ۳ روزه و اشتراک کامل را با **زمان سرور**، **مجوز امضاشده RSA/SHA-256** و **مهلت آفلاین** مدیریت می‌کند. ساختار کلی:

- `license-lib.php`: توابع خالص/مشترک (نرمال‌سازی کد، ساخت claim، امضای توکن، باز کردن DB و جدول‌ها).
- `license.php`: نقطه ورود وب (فقط POST) برای کلاینت `trial.html`.
- `license-admin.php`: ابزار CLI مدیریت (ساخت/نمایش/تمدید/لغو/انتقال).
- `license-pure-test.php`: تست خالص بدون DB (`php server/license-pure-test.php`).
- کلاینت: `license-core.js` + `trial.js`؛ آدرس سرور و کلید عمومی در `config.js` تعریف شده‌اند.

> این فایل‌ها هنوز روی هاست مستقر نشده‌اند و نیازمند تأیید صریح کاربر هستند. `server/trial.php` قدیمی دست‌نخورده باقی مانده است.

## کلیدها و امضا

- توکن: `gl1.<base64url(payload)>.<base64url(signature)>` با امضای RSASSA-PKCS1-v1_5 / SHA-256 روی رشته `gl1.<payload>`.
- payload امضاشده شامل: `v`، `typ` (`goldyab-license`)، `plan` (`trial` یا `full`)، `lid`، `sub` (`sha256(deviceId)`)، `iat`، `exp`، `graceMs`.
- **کلید عمومی** (SPKI DER، base64) در `config.js` با نام `LICENSE_PUBLIC_KEY` جاسازی شده است.
- **کلید خصوصی** هرگز در مخزن نیست؛ باید بیرون از `public_html` و فقط روی سرور در فایل `goldyab-license-private.pem` (Permission 600) یا متغیر محیطی `GOLDYAB_LICENSE_PRIVATE_KEY` قرار گیرد. هیچ کلید خصوصی را در کد، لاگ، مستندات یا خروجی CLI قرار ندهید.
- تغییر/چرخش کلید خصوصی نیازمند انتشار نسخه جدید کلاینت با کلید عمومی جدید است؛ کلید عمومی فعلی را در `config.js` تغییر ندهید مگر با هماهنگی نسخه.

## تنظیمات (بیرون از `public_html`)

نمونه فایل `goldyab-license-config.php` در مسیر کنار `public_html` (مثلاً `/home/USER/domains/amin.ovh/goldyab-license-config.php`):

```php
<?php
return [
    'db_file' => '/home/USER/domains/amin.ovh/goldyab_trial.sqlite',
    'private_key_file' => '/home/USER/domains/amin.ovh/goldyab-license-private.pem',
    'trial_days' => 3,
    'trial_grace_seconds' => 86400,   // مهلت آفلاین تریال بعد از آخرین بررسی آنلاین
    'full_grace_seconds' => 259200,   // ۷۲ ساعت مهلت آفلاین اشتراک
    'allowed_origin' => 'https://kevinmehr1980-glitch.github.io',
];
```

مسیر فایل تنظیمات به‌صورت پیش‌فرض `dirname($_SERVER['DOCUMENT_ROOT']) . '/goldyab-license-config.php'` است و با متغیر محیطی `GOLDYAB_LICENSE_CONFIG` قابل تغییر است. اگر `db_file` خالی باشد، همان مسیر پیش‌فرض `goldyab_trial.sqlite` (کنار `public_html`) استفاده می‌شود تا داده تریال قدیمی حفظ شود.

## استقرار روی DirectAdmin (پس از تأیید صریح)

1. فایل‌های `license.php`، `license-lib.php` و `license-admin.php` را در مسیر وب مثل `/goldyab/` کنار `trial.php` آپلود کنید (فقط `license.php` باید از وب قابل دسترس باشد؛ `license-admin.php` خودش در وب ۴۰۴ می‌دهد و بهتر است از وب هم محافظت شود).
2. کلید خصوصی امضا را بیرون از `public_html` در فایل `goldyab-license-private.pem` و فایل تنظیمات را در مسیر بالا قرار دهید. هر دو باید قابل خواندن توسط PHP باشند و از طریق وب قابل دسترس نباشند.
3. دسترسی نوشتن PHP به فایل SQLite (پوشه بیرون از `public_html`) را تأمین کنید؛ جداول به‌صورت خودکار با اولین درخواست ساخته می‌شوند.
4. تست سلامت/رفتار: `POST https://amin.ovh/goldyab/license.php` با `action=status&id=<hex>` باید پاسخ JSON `ok:true` و توکن امضاشده بدهد. پس از انتقال دستگاه، دستگاه قبلی در `status` پاسخ `409 device_mismatch` می‌گیرد و قفل می‌شود.
5. در صورت وجود `goldyab_trial.sqlite` قبلی، جدول `trial` و شروع تریال کاربران قدیمی حفظ می‌شود.
6. پشتیبان‌گیری: فایل SQLite و کلید خصوصی را جداگانه پشتیبان بگیرید؛ بازیابی باید قبل از شروع دوباره سرویس انجام شود.

## API (`license.php`)

فقط `POST` با `Content-Type: application/x-www-form-urlencoded` (سقف بدنه ۴ کیلوبایت) و `OPTIONS` برای CORS. پاسخ‌ها JSON بدون کش و با هدرهای امنیتی هستند. rate limit: ۶۰ درخواست در دقیقه برای هر IP (`REMOTE_ADDR` هش‌شده).

| action | ورودی | خروجی/خطا |
| --- | --- | --- |
| `status` | `id` (hex 8..64)، `age` اختیاری (میلی‌ثانیه، برای مهاجرت تریال قدیمی) | `{ok:true, now, state, license}`؛ `state`: `active` \| `expired` \| `revoked` \| `trial` \| `trial_expired`؛ برای `revoked` مقدار `license` نال است؛ دستگاه منتقل‌شده قبلی پاسخ `409 device_mismatch` می‌گیرد. |
| `activate` | `id`، `code` | اتصال کد به دستگاه آزاد یا همان دستگاه و صدور مجوز؛ `409 device_mismatch` اگر به دستگاه دیگری متصل است؛ `404 not_found`، `403 revoked`، `400 bad_code` |
| `transfer` | `id`، `code`، `transfer_token` | انتقال اتصال با کد انتقال یک‌بارمصرف و معتبر؛ `403 invalid_transfer` در غیر این صورت |

خطاهای عمومی: `429 rate_limited` (با `Retry-After`)، `413 too_large`، `405 method_not_allowed`، `503 license_unavailable` (بدون جزئیات داخلی؛ جزئیات فقط در `error_log`).

## مدیریت CLI (`license-admin.php`)

فقط از SSH/ترمینال (در وب ۴۰۴ می‌دهد). نمونه:

```bash
# ساخت کد فعال‌سازی ۳۰ روزه (کد فقط یک‌بار چاپ می‌شود)
php server/license-admin.php create --days=30

# فهرست مجوزها (بدون کد خام؛ کد فقط هش‌شده ذخیره می‌شود)
php server/license-admin.php list

# نمایش رویدادهای یک مجوز
php server/license-admin.php show <license_id>

# تمدید ۳۰ روزه (از تاریخ فعلی یا پایان اشتراک، هرکدام دیرتر باشد)
php server/license-admin.php renew <license_id> --days=30

# لغو مجوز (دستگاه در همگام‌سازی بعدی قفل می‌شود)
php server/license-admin.php revoke <license_id>

# صدور کد انتقال یک‌بارمصرف برای تعویض دستگاه (پیش‌فرض ۲۴ ساعت)
php server/license-admin.php transfer <license_id> --hours=24
```

رویدادها در جدول `license_events` ثبت می‌شوند. کد فعال‌سازی فقط به‌صورت `sha256(normalized)` در `code_hash` نگه داشته می‌شود.

## رفتار کلاینت

- در هر بار باز شدن، کلاینت در صورت داشتن توکن معتبر آفلاین ابتدا اپ را سریع باز می‌کند و وضعیت را در پس‌زمینه از سرور تازه می‌کند؛ در غیر این صورت با timeout ۸ ثانیه سرور را صدا می‌زند.
- مجوز فقط وقتی معتبر است که امضای RSA درست باشد، `sub` با `sha256(deviceId)` همان دستگاه بخواند، `min(exp, iat+graceMs)` نگذشته باشد و ساعت دستگاه بیش از ۱۰ دقیقه عقب برنگشته باشد.
- مهلت آفلاین با هر بررسی آنلاین موفق تازه می‌شود ولی هرگز از `exp` (پایان مهلت تریال/اشتراک) بیشتر نمی‌شود.
- لغو/تمدید/انتقال در همگام‌سازی بعدی (دوره‌ای هر ۶ ساعت یا هنگام بازگشت آنلاین/فوکوس) اعمال می‌شود؛ در حالت آفلاین، لغو حداکثر تا پایان مهلت آفلاین/انقضا اعمال نمی‌شود. دستگاه قبلی پس از انتقال، در اولین همگام‌سازی آنلاین با `device_mismatch` قفل و توکن محلی آن پاک می‌شود (در `license_displaced` نگه داشته می‌شود تا تریال تازه نگیرد).
- در همه حالت‌های قفل (انقضا، لغو، پایان مهلت آفلاین، تغییر ساعت، تعویض دستگاه، نبود اینترنت اولیه) بخش «مشاهده و خروجی داده‌های من» بدون بارگذاری اپ و بدون اینترنت در دسترس است و JSON کلیدهای `goldyab.*` را نمایش می‌دهد و به فایل `goldyab-data-YYYY-MM-DD.json` دانلود می‌کند.
- رکورد تریال قدیمی (`goldyab.trial.v1`) تا اولین همگام‌سازی موفق به‌عنوان fallback آفلاین پذیرفته می‌شود و پس از دریافت توکن امضاشده کنار گذاشته می‌شود.

## ریسک‌ها و محدودیت‌های شناخته‌شده

- امنیت سمت کلاینت در برابر ریشه‌دار/دست‌کاری کامل حافظه مرورگر یا پاک‌کردن هم‌زمان هر سه محل ذخیره کامل نیست؛ دستگاه جدید مرورگر بدون `#did` اندروید ممکن است شناسه جدید بگیرد و تریال تازه شروع شود.
- `license-admin.php`/کلید خصوصی باید فقط روی سرور محافظت‌شده باشد؛ نبود کلید خصوصی باعث پاسخ ۵۰۳ می‌شود.
- این سرویس مبتنی بر SQLite تک‌فایلی است و برای چند سرور/replication طراحی نشده؛ برای بار فعلی کافی است و پنل مدیریت وب در فاز ۱۱ اضافه می‌شود.
- اعمال مجوز روی پوسته کامل `index.html` انجام نشده تا مشتریان فعلی نسخه کامل قطع نشوند؛ در صورت نیاز به اشتراک روی نسخه کامل، تصمیم و فاز جداگانه لازم است.
