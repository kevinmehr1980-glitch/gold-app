# مقایسه موازی فاز ۳ — پیش‌شرط قطع مسیر داده قبلی

طبق `GOLD-PLAN.md`، مسیر داده فعلی (`data/rates.json` خام + پشتیبان‌ها) **تا زمانی که حداقل ۱۴ روز مقایسه موازی سالم و مستند نشود قطع نمی‌شود**. وب و اندروید فعلی همچنان از مسیر قبلی می‌خوانند؛ API جدید فقط موازی اجرا و مقایسه می‌شود.

## وضعیت فعلی

| مورد | وضعیت |
| --- | --- |
| کد API و ابزار مقایسه | آماده (فاز ۳) |
| استقرار API روی سرور واقعی و MariaDB | انجام شد روی DirectAdmin (`goldyab.amin.ovh/api/`): دیتابیس `goldyab_db`، جداول `schema.sql`، ingest واقعی ۱۷ دارایی؛ health/rates/history از IP مبدأ تست شد |
| DNS/SSL عمومی | تأیید شد: رکورد `A goldyab → 51.68.102.9` در Cloudflare (DNS-only) موجود است و `https://goldyab.amin.ovh/api/v1/health.php` با گواهی معتبر `200` می‌دهد |
| cron جداگانه ingest | ثبت شد در DirectAdmin: هر ۱۰ دقیقه در دقیقه‌های `2,12,22,32,42,52`، دریافت `data/rates.json` از مخزن و اجرای CLI `ingest.php` (خروجی به `/dev/null`) |
| روزهای مقایسه سالم ثبت‌شده | **۱ روز** (۲۰۲۶-۱۲-۲۵): اولین رکورد در `docs/phase-03-comparison-log.jsonl` با ۱۷/۱۷ دارایی موفق؛ ۱۳ روز پیوسته دیگر تا `ready=true` باقی است (هیچ داده ساختگی ثبت نشده) |
| قطع مسیر قبلی / اتصال اپ به API | انجام نمی‌شود تا `ready=true` شدن خلاصه ۱۴ روزه و تأیید کاربر |

## روش اجرا

پس از استقرار API و ایجاد جداول (انجام شد)، رسیدن ingest به نرخ‌های واقعی (انجام دستی و cron)، و تأیید HTTPS عمومی (انجام شد):

```bash
# هر ۱۰ دقیقه یا حداقل چند بار در روز، در یک زمان‌بند جدا (بدون تغییر cron فعلی نرخ‌ها)
node scripts/compare-rates.mjs \
  --api=https://example.com/goldyab-api/v1/rates.php \
  --log=docs/phase-03-comparison-log.jsonl

# بررسی پیشرفت ۱۴ روز
node scripts/compare-rates.mjs --summary \
  --log=docs/phase-03-comparison-log.jsonl --min-days=14
```

- آدرس `--api` را با آدرس واقعی سرویس جایگزین کنید؛ هیچ آدرس/رمزی در مخزن ذخیره نکنید.
- `--raw` پیش‌فرض فایل خام `data/rates.json` در مخزن است و می‌تواند به آدرس دیگری هم داده شود.
- خطاهای شبکه/HTTP باعث خروج غیرصفر و ثبت نشدن خط نمی‌شوند؛ خطای همان اجرا باید در cron بررسی و ثبت شود.
- `--no-save` برای اجرای آزمایشی بدون افزودن به JSONL.
- تلورانس پیش‌فرض `0.5` تومان مطلق و `0` درصد است زیرا API همان مقادیر فایل اصلی را دریافت می‌کند؛ اختلاف زمانی مجاز `60000` میلی‌ثانیه است. این مقادیر با `--tolerance-abs`، `--tolerance-pct` و `--max-time-diff-ms` قابل تنظیم‌اند.

## نگاشت نمادها

`scripts/compare-rates-core.mjs` این ۱۷ دارایی را مقایسه می‌کند:

| API (`v1/rates.php`) | فایل `data/rates.json` |
| --- | --- |
| `gold18` | `gold18` |
| `mithqal` | `mithqal` |
| `usd` / `usd_buy` | `usd.sell` / `usd.buy` |
| `eur` / `gbp` / `aed` | `eur` / `gbp` / `aed` |
| `coin_emami` / `coin_emami_buy` | `emami.sell` / `emami.buy` |
| `coin_bahar` / `coin_bahar_buy` | `bahar.sell` / `bahar.buy` |
| `coin_half` / `coin_half_buy` | `half.sell` / `half.buy` |
| `coin_quarter` / `coin_quarter_buy` | `quarter.sell` / `quarter.buy` |
| `coin_gram` / `coin_gram_buy` | `gram.sell` / `gram.buy` |

شرایط هر ردیف برای `ok=true`:

- مقدار API و منبع موجود باشد و `|api - raw| <= max(toleranceAbs, |raw| * tolerancePct / 100)`.
- `unit` برابر `toman` و `source` غیرخالی باشد.
- `sourceTime` API با `fetchedAt` فایل اصلی حداکثر به اندازه `max-time-diff-ms` اختلاف داشته باشد.
- `apiVersion` برابر `v1` باشد.

توجه: اگر در یک بازه فایل اصلی کهنه‌تر از ۱۲ ساعت باشد، ingest آن را رد می‌کند و آن مقایسه با `mismatch`/`missing_api` ثبت می‌شود؛ همچنین نرخ کهنه در API با `stale=true` و `alertFresh=false` مشخص می‌شود.

## تعریف «۱۴ روز مقایسه موازی سالم»

`--summary` خطوط JSONL را بر اساس تاریخ تهران گروه‌بندی می‌کند:

- یک روز سالم است اگر حداقل یک رکورد داشته باشد و **هیچ رکورد ناموفقی** در آن روز ثبت نشده باشد.
- `consecutiveHealthyDays` تعداد روزهای سالم پیوسته تا آخرین روز ثبت‌شده است.
- پذیرش وقتی است که `consecutiveHealthyDays >= 14` (`ready=true`). هرگونه خطا در یک روز آن روز را ناسالم می‌کند و شمارش پیوسته را صفر می‌کند.
- روزهای بدون هیچ اجرا، شکاف محسوب می‌شوند و پیوستگی را قطع می‌کنند.

## معیار قطع مسیر قبلی (اختیار کاربر در گام‌های بعد)

1. استقرار API روی HTTPS با DB پایدار و پشتیبان‌گیری.
2. اجرای v1 `ingest.php` در cron جداگانه و ثبت حداقل ۱۴ روز پیوسته `ready=true`.
3. بررسی و مستندسازی هر اختلاف/هشدار کهنگی در همین سند (افزودن یادداشت‌های واقعی؛ بدون داده ساختگی).
4. تأیید صریح کاربر برای تغییر `RATES_URL`/`HISTORY_URL` یا افزودن API به‌عنوان منبع اصلی وب/اندروید و برنامه بازگشت به مسیر قبلی.

تا زمان تکمیل این مراحل، مسیر داده و APKهای فعلی دست‌نخورده می‌مانند.
