# پیشرفت فازهای GOLD-PLAN

## وضعیت کلی

- مبنای نقشه: نسخه `1.0.18` (build 18)
- HEAD مخزن در شروع فاز ۰: `b754982` — کامیت ارجاعی نقشه `6738bd3` در تاریخچه فعلی یافت نشد.
- قاعده: فقط فاز درخواستی انجام می‌شود؛ انتشار/push بدون درخواست صریح انجام نمی‌شود.
- توجه: تغییرات فازهای ۰ تا ۲ به‌صورت محلی در مخزن هستند و هنوز push/منتشر نشده‌اند.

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

## فازهای ۳ تا ۱۲

| فاز | وضعیت | یادداشت |
| --- | --- | --- |
| ۳ · 1.3 | شروع نشده | نیازمند زیرساخت PHP/MariaDB و مقایسه ۱۴ روزه |
| ۴ · 1.4 | شروع نشده | نیازمند سخت‌سازی به‌روزرسان و native |
| ۵ · 1.5 | شروع نشده | نیازمند تصمیم/زیرساخت مجوز امضاشده |
| ۶ · 1.6 | شروع نشده | تعارض با دامنه فعلی (حباب/عیارها) |
| ۷ · 1.7 | شروع نشده | — |
| ۸ · 1.8 | شروع نشده | محدودیت تاریخچه ۸ روزه |
| ۹ · 1.9 | شروع نشده | نیازمند یکسان‌سازی منبع هشدار native |
| ۱۰ · 1.10 | شروع نشده | — |
| ۱۱ · 1.11 | شروع نشده | نیازمند فاز ۳/۵ |
| ۱۲ · 2.0 | شروع نشده | فاز پایانی |

### قدم بعدی پیشنهادی
- طبق گزارش فاز ۰: تصمیم درباره زیرساخت/سیاست تریال/دامنه فازهای ۶ و ۸، و در صورت تمایل شروع فاز ۴ (سخت‌سازی امنیتی بدون وابستگی به سرور) یا فاز ۳ پس از تعیین هاست و MariaDB.
