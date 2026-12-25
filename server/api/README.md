# API نسخه‌دار طلایاب (PHP + MariaDB) — نسخه `v1`

این سرویس برای فاز ۳ ساخته شده و **مسیر داده فعلی اپ (فایل خام `data/rates.json`) را قطع نمی‌کند**. تا تکمیل مقایسه موازی ۱۴ روزه (`docs/phase-03-parallel-comparison.md`) وب و اندروید همچنان از مسیر قبلی می‌خوانند.

## پیش‌نیاز استقرار

- PHP 8.0+ با افزونه‌های `pdo_mysql`، `json`، `date`
- MariaDB 10.4+ (InnoDB / utf8mb4)
- وب‌سرور Apache/Nginx با HTTPS
- دیتابیس و کاربر جداگانه با حداقل دسترسی لازم؛ رمزها فقط در متغیر محیطی

### متغیرهای محیطی

| نام | توضیح |
| --- | --- |
| `GOLDYAB_DB_DSN` | مثال: `mysql:host=localhost;dbname=goldyab;charset=utf8mb4` |
| `GOLDYAB_DB_USER` | کاربر دیتابیس |
| `GOLDYAB_DB_PASS` | رمز دیتابیس |
| `GOLDYAB_ALLOWED_ORIGINS` | اختیاری؛ پیش‌فرض `https://kevinmehr1980-glitch.github.io` (چند origin با کاما) |
| `GOLDYAB_INGEST_TOKEN` | برای فراخوانی HTTP اسکریپت `ingest.php`؛ در CLI لازم نیست |
| `GOLDYAB_HISTORY_DAYS` | اختیاری؛ نگهداری تاریخچه، پیش‌فرض ۳۰ روز (۱ تا ۳۶۵) |
| `GOLDYAB_RATE_LIMIT_PER_MIN` | اختیاری؛ سقف درخواست هر IP برای `rates` در هر دقیقه، پیش‌فرض ۱۲۰ (کلید فایل تنظیمات: `rate_limit_per_min`) |

هیچ رمز یا کلیدی در کد یا مخزن قرار نگیرد. `lib/` و `tests/` باید از دسترس وب خارج باشند (فایل‌های `.htaccess` همراه است؛ در Nginx با `location` مسدود کنید).

### روش تنظیمات در DirectAdmin (هاست اشتراکی)

اگر امکان تنظیم env متغیرهای PHP-FPM را ندارید، فایل `config.example.php` را به بیرون از `public_html` کپی کنید با نام `goldyab-api-config.php` و مقادیر واقعی را داخل آن بگذارید. نمونه مسیر برای ساب‌دامین `goldyab.amin.ovh`:

```
/home/USER/domains/goldyab.amin.ovh/goldyab-api-config.php   ← تنظیمات (بیرون public_html)
/home/USER/domains/goldyab.amin.ovh/public_html/api/          ← محتویات پوشه server/api
```

`bootstrap.php` این فایل را خودکار پیدا می‌کند (یا با `GOLDYAB_CONFIG_FILE` مسیرش را بدهید). اگر هم env و هم فایل تنظیمات باشند، env اولویت دارد. مقادیر قابل قبول در فایل: `dsn`، `user`، `pass`، `allowed_origins` (رشته یا آرایه)، `ingest_token`، `history_days`، `rate_limit_per_min`.

### مراحل DirectAdmin (خلاصه)

1. **DNS:** اگر DNS دامنه روی Cloudflare است (مثل `amin.ovh` با نیم‌سرورهای Cloudflare)، رکورد `A` برای `goldyab` به IP سرور (مثلاً `51.68.102.9`) یا `CNAME` به `amin.ovh` باید در Cloudflare ساخته شود؛ ساخت ساب‌دامین در DirectAdmin به‌تنهایی اگر DNS خارجی باشد کافی نیست. پس از انتشار DNS، برای ساب‌دامین SSL (Let's Encrypt) فعال کنید.
2. **دیتابیس:** در DirectAdmin → MySQL Management یک دیتابیس و کاربر بسازید (نام‌ها معمولاً پیشوند `USER_` می‌گیرند) و همه دسترسی‌ها را به کاربر بدهید.
3. **PHP:** نسخه PHP ساب‌دامین را 8.0 یا بالاتر انتخاب کنید و مطمئن شوید `pdo_mysql` فعال است.
4. **فایل‌ها:** محتویات `server/api/` را در `public_html/api/` آپلود کنید (به‌صورت زیپ در File Manager و Extract). فایل‌های `lib/` و `tests/` نباید از وب قابل خواندن باشند؛ `.htaccess` همراه است.
5. **تنظیمات:** فایل `goldyab-api-config.php` را بیرون از `public_html` با اطلاعات DB بسازید (بخش بالا).
6. **ساخت جداول:** از Terminal/SSH یا Cron Job یک‌بار اجرا کنید:
   `php /home/USER/domains/goldyab.amin.ovh/public_html/api/migrate.php`
   (یا `schema.sql` را در phpMyAdmin وارد کنید.)
   نسخه فاز ۴ جدول `api_rate_limits` را اضافه می‌کند؛ در نصب موجود باید schema به‌روزرسانی/مجدداً وارد شود (idempotent با `CREATE TABLE IF NOT EXISTS`).
7. **بررسی:** `https://goldyab.amin.ovh/api/v1/health.php` باید `{"ok":true,...}` بدهد.
8. **ingest و مقایسه:** پس از رسیدن داده واقعی، `compare-rates.mjs` را با `--api=https://goldyab.amin.ovh/api/v1/rates.php` اجرا کنید و ۱۴ روز پیوسته ثبت کنید. مسیر اصلی اپ تا آن زمان تغییر نمی‌کند.

## نصب

1. فایل‌ها را زیر مسیر وب مثلاً `/goldyab-api/` قرار دهید (فایل‌های `v1/*.php` و `ingest.php`/`market.php`/`migrate.php` قابل دسترس، `lib/` و `tests/` مسدود).
2. متغیرهای محیطی را در PHP-FPM/Apache تنظیم کنید.
3. ساخت جداول:
   ```bash
   php server/api/migrate.php
   ```
   این کار `schema.sql` (idempotent) را اجرا و منابع/دارایی‌ها/وضعیت بازار را seed می‌کند. در صورت نبود CLI می‌توان `schema.sql` را مستقیم در phpMyAdmin وارد کرد.
4. تست سلامت:
   ```bash
   curl -sS https://example.com/goldyab-api/v1/health.php
   ```

## Endpointها

### `GET /v1/rates.php`

پارامتر اختیاری: `symbols=gold18,coin_emami` (فیلتر؛ نماد ناشناخته → `400 bad_symbols`).

پاسخ نمونه:

```json
{
  "apiVersion": "v1",
  "generatedAt": 1767268800000,
  "baseCurrency": "toman",
  "market": {
    "closed": false,
    "reason": null,
    "date": "2026-01-01",
    "dayOfWeek": 4,
    "friday": false,
    "holiday": false,
    "manual": false
  },
  "rates": {
    "gold18": {
      "symbol": "gold18",
      "title": "طلای ۱۸ عیار",
      "unit": "toman",
      "value": 24846000,
      "source": "primary",
      "sourceTime": 1767268500000,
      "sourceTimeIso": "2026-01-01T12:15:00Z",
      "fetchedAt": 1767268800000,
      "prevValue": 24790000,
      "change": 56000,
      "changePct": 0.2259,
      "stale": false,
      "alertFresh": true
    }
  }
}
```

- `value`، `min/max` و واحد همه به تومان‌اند (`unit: toman`).
- `sourceTime` زمان اعلامی/مربوط به همان دارایی است؛ `fetchedAt` زمان دریافت سرور.
- `change` و `changePct` اختلاف با مقدار معتبر قبلی همان دارایی‌اند (اگر مقدار قبلی نباشد `null`).
- `stale` یعنی خارج از پنجره ۱۲ ساعته/آینده‌دار؛ `alertFresh` یعنی تازه‌تر از ۶۰ دقیقه و قابل استفاده برای هشدار.
- پاسخ `Cache-Control: public, max-age=60, stale-while-revalidate=300` و `ETag` دارد؛ درخواست با `If-None-Match` می‌تواند `304` بگیرد.
- در خطای DB پاسخ `503 {"error":"rates_unavailable"}` بدون جزئیات داخلی.
- محدودیت نرخ (فاز ۴): پیش‌فرض ۱۲۰ درخواست در دقیقه برای هر IP؛ `history` ۶۰ و `health` ۲۴۰. عبور از سقف پاسخ `429 {"error":"rate_limited"}` با هدر `Retry-After` می‌دهد.

### `GET /v1/history.php?symbol=gold18&hours=168`

- `symbol` پیش‌فرض `gold18` و فقط از نمادهای مجاز.
- `hours` پیش‌فرض `168` و بازه مجاز `1..720`.
- خروجی: `points: [[ms, value], ...]` صعودی، همراه `apiVersion`، `symbol`، `unit`، `from`، `to`. کش ۶۰ ثانیه + ETag.

### `GET /v1/health.php`

`{"ok":true,"apiVersion":"v1","time":...,"db":"ok"}` — بدون کش (`no-store`) و بدون داده حساس.

## دریافت نرخ (`ingest.php`)

- **CLI (پیشنهادی برای cron):**
  ```bash
  php server/api/ingest.php --file=/path/to/rates.json
  # یا: cat rates.json | php server/api/ingest.php
  ```
- **HTTP (اختیاری):** `POST` با هدر `X-Ingest-Token: <GOLDYAB_INGEST_TOKEN>` و بدنه JSON.

دو فرمت ورودی پشتیبانی می‌شود:

1. فرمت فعلی `data/rates.json` (آداپتور خودکار):
   ```json
   {
     "fetchedAt": "2026-01-01T12:15:00Z",
     "source": "primary",
     "usd": {"sell": 95000, "buy": 94500},
     "gold18": 24846000,
     "mithqal": 26339200,
     "eur": 105000, "gbp": 120000, "aed": 25000,
     "emami": {"sell": 253000000, "buy": 252000000},
     "bahar": {"sell": 245000000, "buy": 244000000},
     "half": {"sell": 131000000, "buy": 130000000},
     "quarter": {"sell": 72500000, "buy": 72000000},
     "gram": {"sell": 36000000, "buy": 35000000}
   }
   ```
2. فرمت canonical (زمان/منبع هر دارایی جدا):
   ```json
   {
     "source": "primary",
     "defaultAt": "2026-01-01T12:15:00Z",
     "rates": {
       "gold18": {"value": 24846000, "unit": "toman", "at": "2026-01-01T12:15:00Z", "source": "primary"},
       "coin_emami": {"value": 253000000, "at": "2026-01-01T12:15:00Z"}
     }
   }
   ```

قواعد اعتبارسنجی (هم‌ارز `freshness-core.js` و `Freshness.java`):

- مقدار باید در بازه مجاز همان دارایی باشد (مثلاً گرم ۱۸: `1e6..1e9` تومان؛ سکه‌ها: `1e6..1e11`).
- زمان باید معتبر، حداکثر ۱۰ دقیقه جلوتر از ساعت سرور و حداکثر ۱۲ ساعت کهنه باشد.
- منبع باید در `rate_sources` وجود داشته و `enabled=1` باشد (`primary`، `backup-a`، `backup-b`).
- واحد باید `toman` باشد (تبدیل واحد در API انجام نمی‌شود).
- هر دارایی نامعتبر فقط رد می‌شود و **مقدار قبلی در `rates` دست‌نخورده می‌ماند**؛ زمان قدیمی‌تر از مقدار فعلی هم رد می‌شود.
- تغییر معتبر مقدار قبلی را در `prev_value/prev_at` نگه می‌دارد تا اختلاف در API محاسبه شود.
- تاریخچه ساعتی در `rate_history` با کلید یکتای `(symbol, bucket_hour)` ثبت و طبق `GOLDYAB_HISTORY_DAYS` هرس می‌شود.
- هر اجرا در `ingest_runs` ثبت می‌شود. خروجی CLI: `0` موفق کامل، `2` پذیرش جزئی با ردشده، `1` رد کامل/خطای DB.

نمونه cron (هر ۱۰ دقیقه، فقط در صورت موفقیت فایل اصلی):

```cron
*/10 * * * * cd /path/to/api && php ingest.php --file=/path/to/rates.json >> /var/log/goldyab-ingest.log 2>&1
```

خروجی JSON خلاصه شامل `accepted`، `rejected` (`symbol`/`reason`)، `errors` و `status` است. هیچ کلید/رمز/اطلاعات حساسی در لاگ نوشته نمی‌شود.

## مدیریت منابع و تعطیلی

- منابع در جدول `rate_sources` (`priority`، `enabled`) مدیریت می‌شوند؛ غیرفعال‌کردن یک منبع باعث رد کاندیدهای آن در ingest می‌شود.
- جایگزینی منبع در سمت مصرف‌کننده یا ingest با منبع دیگر همان دارایی انجام می‌شود؛ مقدار نامعتبر هرگز جایگزین مقدار معتبر نمی‌شود.
- مدیریت تعطیلات و بستن دستی (CLI):
  ```bash
  php server/api/market.php list
  php server/api/market.php add-holiday 2026-03-21 "تعطیل رسمی"
  php server/api/market.php remove-holiday 2026-03-21
  php server/api/market.php close "بازار نیمه‌تعطیل"
  php server/api/market.php open
  ```
  جمعه‌ها (به وقت تهران) به‌صورت خودکار تعطیل در نظر گرفته می‌شوند؛ بستن دستی اولویت توضیح بیشتری دارد.

## تست‌ها

- تست خالص PHP (بدون DB):
  ```bash
  php server/api/tests/pure-test.php
  ```
- تست یکپارچه DB (روی محیط دارای MariaDB): پس از `migrate.php`، یک payload نمونه به `ingest.php` بدهید، سپس `v1/rates.php` و `v1/history.php` را بررسی کنید و یک مقدار خارج از بازه بفرستید تا رد شدن و دست‌نخوردن مقدار قبلی تأیید شود. این تست در محیط محلی فعلی (بدون PHP/MariaDB) اجرا نشده و «در انتظار تأیید» است.

## امنیت و محدودیت‌ها

- CORS فقط برای origin اپ؛ بدون credentials؛ متدهای غیرمجاز رد می‌شوند.
- `migrate.php`/`market.php` فقط CLI؛ `ingest.php` فقط CLI یا توکن محیطی.
- خطاها بدون stack trace و بدون اطلاعات DB برگردانده می‌شوند؛ جزئیات فقط در `error_log` سرور.
- محدودیت نرخ درخواست (فاز ۴): جدول `api_rate_limits` با upsert اتمی و کلید hash شده از IP کلاینت (`REMOTE_ADDR`) + بازه زمانی؛ در صورت خطای DB/نبود جدول به‌صورت fail-open با ثبت در `error_log` عمل می‌کند تا سرویس نرخ مختل نشود. پاکسازی ردیف‌های قدیمی به‌صورت دوره‌ای انجام می‌شود. در وب‌سرور/CDN هم اعمال محدودیت توصیه می‌شود.
- هدرهای امنیتی روی پاسخ‌های JSON/OPTIONS: `X-Content-Type-Options: nosniff`، `X-Frame-Options: DENY`، `Referrer-Policy: no-referrer`، `Permissions-Policy: geolocation=(), microphone=(), camera=()` و `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`.
- `server/trial.php` نیز فقط POST/OPTIONS می‌پذیرد، بدنه را حداکثر ۴ کیلوبایت می‌خواند، شناسه را با regex محدود می‌کند، هدر امنیتی/CORS می‌فرستد و rate limit SQLite (۶۰ درخواست در دقیقه بر پایه IP هش‌شده) دارد.
- احراز هویت/پنل مدیریت، چندین سرور و replication، و اتصال اپ به این API در فازهای بعد و پس از ۱۴ روز مقایسه موازی انجام می‌شود.
