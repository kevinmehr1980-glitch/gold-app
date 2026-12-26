# فرمول‌ها، ضرایب، واحد پول و گرد کردن

منبع اصلی محاسبات `engine.js` است و در Node و مرورگر یکسان است. همه محاسبه‌ها بر پایه قیمت هر گرم طلای ۱۸ عیار (تومان) هستند.

## واحد پایه پول

- واحد پایه: **تومان** (`MONEY.BASE = 'toman'`)
- نسبت تبدیل: `1 toman = 10 rial` (`MONEY.RIAL_PER_TOMAN = 10`)
- توابع:
  - `rialToToman(rial)`
  - `tomanToRial(toman)`
  - `convertMoney({ amount, from, to })` — واحدهای مجاز `'toman'` و `'rial'`؛ ورودی نامعتبر `NaN` برمی‌گرداند.
- APIهای فعلی خرید/فروش/بودجه/سکه همگی ورودی و خروجی تومان دارند و چیزی از واحد پول تغییر نکرده است.

## دقت وزن و گرد کردن

- `ROUNDING.WEIGHT_DECIMALS = 4` (نمایش وزن تا ۴ رقم اعشار؛ `roundWeight(value)`)
- `ROUNDING.MONEY_DISPLAY_STEP = 1000`، `ROUNDING.MONEY_DISPLAY_MODE = 'nearest'`
- `roundTo(value, step)`، `roundMoneyDisplay(value)` (گرد کردن نمایشی مبالغ خرید/فروش به هزار تومان با `Math.round` برای اعداد مثبت)
- **محاسبات موتور گرد نمی‌شوند**؛ فقط نمایش مبالغ تب خرید/فروش و عنوان نرخ آن‌ها با `render.js` از `E.roundMoneyDisplay` عبور می‌کند. نرخ‌های اصلی/سکه/مظنه/نمودار همچنان با `fmt` به تومان صحیح نمایش داده می‌شوند.
- وزن‌ها و درصدها در نمایش گرد نمی‌شوند؛ `gramText` برای بودجه تا ۴ رقم اعشار و برای مبالغ خیلی کوچک معادل سوت نشان می‌دهد.

## ضرایب و نسخه‌گذاری تاریخی

ضرایب در `COEFFICIENT_DEFS` تعریف و به `COEFFICIENT_VERSIONS` تبدیل می‌شوند. در حال حاضر یک نسخه پایه داریم:

| نسخه | `effectiveFrom` | توضیح |
| --- | --- | --- |
| `v1` | `2020-01-01T00:00:00Z` | مبنای فنی نسخه‌گذاری (نه ادعای تاریخی بازار) |

نسخه `v1` شامل این ضرایب است:

| ثابت | مقدار |
| --- | --- |
| `MESGHAL_GRAMS` | `4.6083` |
| `MAZANEH_KARAT` | `17` |
| `KARAT` | `18` |
| `OUNCE_GRAMS` | `31.1035` (فعلاً در محاسبات UI استفاده نمی‌شود) |
| خلوص پایه ۱۸ عیار | `0.75` (`KARAT / 24`) |
| سکه امامی/بهار | وزن ۸٫۱۳۳، خلوص ۰٫۹۰۰ |
| نیم / ربع / گرمی | ۴٫۰۶۶۵ / ۲٫۰۳۳۲۵ / ۱٫۰، خلوص ۰٫۹۰۰ |
| سکه پارسیان | وزن = سوت ÷ ۱۰۰۰ گرم، خلوص ۰٫۷۵، وزن‌ها ۱۰۰ تا ۱۵۰۰ سوت با گام ۱۰۰ |

- `coefficientsAt(ms, versions?)` نسخه معتبر در زمان `ms` را برمی‌گرداند (قدیمی‌ترین نسخه اگر زمان قبل از همه باشد).
- تابع‌های وابسته به ضریب (`ratesFromMazaneh`، `convertUnits`، `coinDeal`) پارامترهای اختیاری `at`/`versions`/`coeff` می‌پذیرند؛ فراخوانی بدون آن‌ها مثل قبل از آخرین نسخه استفاده می‌کند.
- **قاعده تغییر آینده:** برای تغییر ضرایب، نسخه جدید با `effectiveFrom` اضافه شود و نسخه‌های قبلی دست‌نخورده بمانند؛ در تست‌ها ثابت شده نتیجه محاسبه با نسخه قدیمی در زمان تاریخی با وجود نسخه جدید تغییر نمی‌کند.
- `CONST`، `COINS` و `PARSIAN` صادرشده از `engine.js` از آخرین نسخه ساخته می‌شوند و سازگاری کد فعلی را حفظ می‌کنند.

## فرمول‌ها

### تبدیل مظنه و گرم ۱۸
```
geram18 = (mazaneh / MESGHAL_GRAMS) * (KARAT / MAZANEH_KARAT)
```
با ضرایب `v1`: `(mazaneh / 4.6083) * (18 / 17)`. `ratesFromGeram18(g)` فقط `{ geram18: g }` برمی‌گرداند. مظنه نمایش‌داده‌شده در اپ از فیلد مستقیم `mithqal` فایل نرخ می‌آید و از گرم ۱۸ محاسبه نمی‌شود.

### تبدیل عیار (فقط ابزار داخلی موتور)
```
karatToPurity(karat) = karat / 24
purityToKarat(purity) = purity * 24
priceForKarat({ geram18, karat, baseKarat = 18 }) = geram18 * (karat / baseKarat)
```
رابط کاربری همچنان فقط ۱۸ عیار را نشان می‌دهد؛ این توابع برای محاسبات داخلی/فازهای بعدی و تست هستند.

### خرید طلا (طلای نو ۱۸ عیار)
ورودی‌ها: `weight` (گرم)، `geram18`، `ojratPct`، `soodPct`، `taxPct`
```
base  = weight * geram18
ojrat = base * ojratPct / 100
sood  = (base + ojrat) * soodPct / 100
tax   = (ojrat + sood) * taxPct / 100
total = base + ojrat + sood + tax
perGramTotal = total / weight   (اگر weight > 0)
```
مالیات فقط روی اجرت + سود اعمال می‌شود.

### بودجه معکوس خرید
```
factor = 1 + o + (1 + o) * s + (o + (1 + o) * s) * t
perGramTotal = geram18 * factor
grams = budget / perGramTotal
```
که `o`, `s`, `t` همان درصدها تقسیم بر ۱۰۰ هستند.

### فروش طلا
```
value = weight * geram18
fee   = value * feePct / 100
net   = value - fee
netPerGram = net / weight   (اگر weight > 0)
```

### قیمت پارسیان
```
parsianPrice(geram18, sot) = geram18 * (sot / 1000)
```

### معامله سکه
```
purity18 = KARAT / 24   (= 0.75)
intrinsicEach = weight * (purity / purity18) * geram18
intrinsic     = intrinsicEach * count
total         = price * count
```
قیمت بازار سکه‌های بانک مرکزی در فایل نرخ (فروش/خرید) موجود است و شامل حباب بازار می‌شود؛ محاسبه `intrinsic` فقط ارزش طلای ذاتی است و عدد حباب نمایش داده نمی‌شود.

## ماشین‌حساب‌های فاز ۶ (همه ۱۸ عیار)

همه توابع جدید در `engine.js` خالص‌اند، فرضیات را در `CALC_ASSUMPTIONS` و خروجی `assumptions` برمی‌گردانند و در ورودی نامعتبر `valid: false`، `error` و مقادیر عددی `NaN` می‌دهند. توابع قدیمی (`buyGold`، `sellGold`، `coinDeal` و ...) بدون تغییر مانده‌اند.

### طلای ساخته‌شده (نو) — `madeGold`
ورودی: `weight` (گرم)، `geram18`، `ojratPct`، `soodPct`، `taxPct`. فرمول دقیقاً همان `buyGold` است:
```
base  = weight * geram18
ojrat = base * ojratPct / 100
sood  = (base + ojrat) * soodPct / 100
tax   = (ojrat + sood) * taxPct / 100
total = base + ojrat + sood + tax
perGramTotal = weight > 0 ? total / weight : 0
```
فرض: طلای نو ۱۸ عیار؛ مالیات فقط روی اجرت + سود.

### طلای دست دوم — `usedGold`
ورودی: `weight`، `geram18`، `discountPct` (۰ تا ۱۰۰، پیش‌فرض ۰).
```
base     = weight * geram18
discount = base * discountPct / 100
total    = base - discount
perGramTotal = weight > 0 ? total / weight : 0
```
فرض: بدون اجرت ساخت، سود و مالیات؛ کسری توافقی از ارزش پایه کم می‌شود.

### طلای آب‌شده — `meltedGold`
ورودی: `weight`، `geram18`، `feePct` (۰ تا ۱۰۰، پیش‌فرض ۰).
```
value = weight * geram18
fee   = value * feePct / 100
net   = value - fee
perGramTotal = weight > 0 ? net / weight : 0
```
فرض: بدون اجرت، سود و مالیات؛ کسری آب‌شدن/عیارسنجی کسر می‌شود.

### تعویض طلا — `exchangeGold`
ورودی: `oldWeight`، `newWeight`، `geram18`، `ojratPct`، `soodPct`، `taxPct`، `oldFeePct` (پیش‌فرض ۰).
```
oldValue  = oldWeight * geram18
oldFee    = oldValue * oldFeePct / 100
oldCredit = oldValue - oldFee
newBase/newOjrat/newSood/newTax/newTotal/newPerGramTotal = فرمول madeGold(newWeight, ...)
difference = newTotal - oldCredit
payable    = max(difference, 0)
refundable = max(-difference, 0)
```
فرض: هر دو ۱۸ عیار؛ طلای قدیم با نرخ پایه منهای کسری (بدون لحاظ اجرت قبلی) و طلای جدید با اجرت/سود/مالیات کامل؛ مابه‌التفاوت مثبت پرداختی و منفی برگشتی است.

### ارزش نظری سکه — `coinTheoretical`
ورودی: `coinKey`، `geram18`، `count` (عدد صحیح ≥ ۱)، و اختیاری `at`/`versions`/`coeff`.
```
purity18      = KARAT / 24 = 0.75
weight18Each  = weightCoin * (purityCoin / purity18)
intrinsicEach = weight18Each * geram18
intrinsic     = intrinsicEach * count
```
فرض: وزن/خلوص از نسخه ضرایب معتبر در زمان داده‌شده می‌آید؛ سکه ناشناخته یا تعداد نامعتبر رد می‌شود.

### حباب سکه — `coinBubble` (فقط موتور؛ در رابط نمایش داده نمی‌شود)
ورودی: `price` (قیمت بازار هر سکه)، `coinKey`، `geram18`، `count` و اختیاری‌های ضرایب.
```
bubbleEach  = price - intrinsicEach
bubblePct   = bubbleEach / intrinsicEach * 100
bubbleTotal = bubbleEach * count
marketTotal = price * count
```
طبق تصمیم قبلی کاربر، عدد حباب در رابط کاربری نمایش داده نمی‌شود؛ این تابع برای محاسبات داخلی و تست است.

### سربه‌سر سکه — `coinBreakEven`
ورودی: `price`، `coinKey`، `geram18`، `feePct` (۰ تا کمتر از ۱۰۰)، `count` و اختیاری‌های ضرایب.
```
keepRatio             = 1 - feePct / 100
breakEvenMarketEach   = price / keepRatio
breakEvenGeram18      = breakEvenMarketEach / weight18Each
requiredGoldChangePct = (breakEvenGeram18 / geram18 - 1) * 100
```
فرض: قیمت سربه‌سر گرم ۱۸ نرخی است که ارزش نظری هر سکه پس از کسر کارمزد فروش برابر قیمت خرید شود؛ حباب در نقطه سربه‌سر صفر فرض می‌شود.

### سربه‌سر طلای ساخته‌شده — `goldBreakEven`
ورودی: `geram18`، `ojratPct`، `soodPct`، `taxPct`، `sellFeePct` (۰ تا کمتر از ۱۰۰).
```
buyPerGramTotal      = perGramTotal از madeGold با وزن ۱ گرم
keepRatio            = 1 - sellFeePct / 100
currentSellNetPerGram = geram18 * keepRatio
breakEvenGeram18     = buyPerGramTotal / keepRatio
difference           = breakEvenGeram18 - geram18
differencePct        = difference / geram18 * 100
```
فرض: طلای ساخته‌شده بعداً با نرخ گرم ۱۸ و کارمزد فروش واردشده فروخته می‌شود.

## سبد و دفتر تراکنش‌ها (فاز ۷) — `portfolio-core.js`

منطق خالص در `portfolio-core.js` است و هیچ ماندهٔ ذخیره‌شده‌ای مبنای محاسبه نیست؛ `replayPortfolioDb` همه مانده‌ها را از تراکنش‌ها بازسازی می‌کند. ترتیب بازسازی: زمان تراکنش صعودی و در زمان برابر ترتیب ورود.

- واحد سبد فقط وزن طلای ۱۸ عیار (گرم) و بهای تمام‌شده (تومان) است؛ موجودی ریالی/نقدی جدا نگهداری نمی‌شود.
- **خرید (`buy`):**
  ```
  cost += weight * pricePerGram + fee
  weight += weight
  ```
- **فروش جزئی/کامل (`sell`):**
  ```
  avgCost = weight > 0 ? cost / weight : 0
  costOut = avgCost * soldWeight
  proceeds = soldWeight * pricePerGram - fee
  realizedProfit += proceeds - costOut
  cost -= costOut
  weight -= soldWeight
  ```
  اگر وزن به صفر برسد، وزن و بهای تمام‌شده صفر می‌شوند. فروش بیش از موجودی، شناسه تکراری، شماره فاکتور تکراری در همان سبد و ورودی نامعتبر رد می‌شود و DB تغییر نمی‌کند.
- **انتقال بین سبدها (`transfer`):** وزن و بهای تمام‌شده به میانگین موزون مبدأ از سبد مبدأ کم و به مقصد اضافه می‌شود؛ هزینه انتقال به بهای تمام‌شده مقصد اضافه می‌شود؛ سود محقق‌شده تغییر نمی‌کند.
  ```
  costOut = avgCostFrom * weight
  from.weight -= weight ; from.cost -= costOut
  to.weight += weight ; to.cost += costOut + fee
  ```
- **هزینه (`fee`):** مبلغ هزینه از سود محقق‌شده کم و در هزینه‌ها/کارمزدها ثبت می‌شود.
- **خلاصه سبد:**
  ```
  avgCostPerGram = weight > 0 ? cost / weight : 0
  currentValue = geram18 > 0 ? weight * geram18 : null
  unrealizedProfit = currentValue != null ? currentValue - cost : null
  totalProfit = currentValue != null ? realizedProfit + unrealizedProfit : null
  ```
  سود محقق‌شده همیشه از تراکنش‌ها در دسترس است؛ ارزش روز/سود محقق‌نشده/سود کل فقط با نرخ گرم ۱۸ معتبر محاسبه می‌شوند.
- **فاکتور (`buildInvoice`):** برای خرید/فروش دارای شماره فاکتور (یا هر تراکنش خرید/فروش درخواستی): `amount = weight * pricePerGram`، `total = buy ? amount + fee : amount - fee`.
- **قفل و پشتیبان:** PIN با PBKDF2-SHA256 و salt تصادفی هش می‌شود (PIN خام ذخیره نمی‌شود)؛ خروجی ساده بدون قفل است؛ پشتیبان رمزگذاری‌شده با PBKDF2-SHA256 (پیش‌فرض ۱۵۰٬۰۰۰ دور) + AES-GCM و salt/iv تصادفی است و بازیابی، ساختار و مانده‌ها را دوباره اعتبارسنجی و از تراکنش‌ها بازسازی می‌کند.

## تحلیل تاریخچه، تقویم شمسی، افت، بازده و شبیه‌سازی (فاز ۸) — `analytics-core.js`

- **تقویم شمسی:** تبدیل میلادی↔شمسی با الگوریتم خالص (سازگار با jalaali) و بدون اتکا به ICU؛ برای تبدیل زمان به تاریخ از منطقه زمانی تهران با آفست ثابت `+03:30` استفاده می‌شود (تغییر ساعت رسمی سال‌های دور لحاظ نمی‌شود). قالب‌ها: `full` → `YYYY/MM/DD`، `md` → `MM/DD`، `ym` → `YYYY/MM`، و ساعت تهران `HH:mm`.
- **پاک‌سازی تاریخچه (`parseHistory`/`cleanPoints`):** فقط جفت‌های `[ms, value]` با زمان متناهی مثبت و `value` در بازه `[1e6, 1e9]` پذیرفته می‌شوند؛ مرتب‌سازی صعودی و حذف زمان تکراری (آخرین مقدار).
- **بازه‌ها (`RANGES`):** `24h`، `3d`، `7d`، `all`. برای بازه‌های زمان‌دار، شروع درخواستی `now - ms` است؛ اگر نقطه‌ای درست قبل از شروع موجود و فاصله‌اش تا اولین نقطه داخل بازه حداکثر `GAP_MS` (۲ ساعت) باشد به‌عنوان لنگر (baseline) اضافه می‌شود. اگر لنگر نباشد یا فاصله بزرگ باشد یا داده پیش از `now` تمام شده باشد، `limitedByHistory=true` است. بازه `all` محدودیت ندارد.
- **شکاف داده:** فاصله بیش از `GAP_MS = 2h` بین دو نقطه شکاف است (`findGaps`)؛ `splitSegments` نمودار را در شکاف‌ها به قطعه‌های جدا می‌شکند و هیچ درون‌یابی‌ای انجام نمی‌شود.
- **آمار بازه (`computeSeriesStats`):**
  ```
  changeAbs = lastPrice - firstPrice
  changePct = (changeAbs / firstPrice) * 100
  currentDrawdownPct = (high - last) / high * 100
  ```
  افت حداکثر (`computeDrawdown`): بیشینه `(سقف تا هر نقطه - مقدار) / سقف` با ذخیره سقف/کف و زمان‌ها؛ برای سری صعودی یکنوا صفر است.
- **مقایسه بازده (`yieldComparison`/`compareRanges`):**
  ```
  grossPct = (endPrice - startPrice) / startPrice * 100
  netPct = ((endPrice * (1 - sellFeePct/100)) / (startPrice * (1 + buyCostPct/100)) - 1) * 100
  costDragPct = grossPct - netPct
  ```
  `buyCostPct` در رابط از فرمول خرید طلای ساخته‌شده با اجرت/سود/مالیات فعلی (ضریب هزینه خرید) و `sellFeePct` از کارمزد فروش تنظیمات گرفته می‌شود؛ بازه‌های `24h/3d/7d/all` با هم مقایسه می‌شوند و محدودیت تاریخچه/شکاف در نتیجه علامت‌گذاری می‌شود.
- **نقاط معامله (`selectTradeMarkers`):** فقط تراکنش‌های `buy`/`sell` سبد فعال در `[from, to]` با وزن و قیمت مثبت؛ انتقال و هزینه علامت نمی‌خورند.
- **شبیه‌سازی تاریخی (`simulateHistorical`):**
  ```
  effectiveBuyPrice = startPrice * (1 + buyFeePct/100)
  grams = amount / effectiveBuyPrice
  buyFee = amount - grams * startPrice
  grossEnd = grams * endPrice
  sellFee = grossEnd * sellFeePct/100
  finalValue = grossEnd - sellFee
  profit = finalValue - amount
  returnPct = profit / amount * 100
  ```
  خرید یک‌جا در ابتدای بازه و فروش در پایان داده موجود؛ محدودیت پوشش و تعداد شکاف‌ها در نتیجه گزارش می‌شود. `amount` باید مثبت و معتبر باشد و درصدها بین ۰ تا ۱۰۰؛ در غیر این صورت خطای `invalid_amount`/`invalid_fee`؛ داده کمتر از دو نقطه `insufficient_data`.
- **حباب سکه:** در رابط کارت «حباب سکه امامی» از تابع موتور `coinBubble` (فاز ۶) استفاده می‌شود: `intrinsicEach = weight × (purity / 0.75) × geram18`، `bubbleEach = price - intrinsicEach`، `bubblePct = bubbleEach / intrinsicEach × 100`. تاریخچه حباب موجود نیست و این نمایش یک عکس لحظه‌ای است.

## فرمول‌های تأییدنشده / نیازمند تأیید کسب‌وکار

1. خلوص ۰٫۷۵ و رابطه «هر ۱۰۰۰ سوت = ۱ گرم ۱۸ عیار» برای سکه پارسیان به‌عنوان فرض فعلی ثبت شده است.
2. وزن و خلوص سکه‌های بانک مرکزی (۸٫۱۳۳ گرم / ۰٫۹ و مشتقات نیم/ربع/گرمی) باید با مشخصات رسمی تأیید شود.
3. مبنای سود فروشنده روی (ارزش طلا + اجرت) و مبنای مالیات روی (اجرت + سود) عرف فعلی کد است.
4. گام گرد کردن نمایشی ۱۰۰۰ تومان و حالت nearest برای خرید/فروش، تصمیم محصولی فعلی است.
5. `effectiveFrom` نسخه `v1` (`2020-01-01`) فقط برای نسخه‌گذاری فنی انتخاب شده و سابقه تاریخی بازار را ادعا نمی‌کند.
6. فرضیات فاز ۶: طلای دست دوم و آب‌شده بدون اجرت/سود/مالیات و فقط با کسری توافقی؛ در تعویض، طلای قدیم با نرخ پایه منهای کسری و بدون لحاظ اجرت قبلی ارزش‌گذاری می‌شود؛ سربه‌سر سکه با فرض صفرشدن حباب و کسر کارمزد فروش و سربه‌سر طلای ساخته‌شده با فرض فروش با نرخ گرم ۱۸ آینده و کسر کارمزد فروش است. این موارد نیازمند تأیید کسب‌وکار هستند.
7. فرضیات فاز ۷: بهای خرید شامل هزینه خرید است؛ فروش با میانگین موزون; انتقال بدون سود محقق‌شده و با افزودن هزینه انتقال به بهای مقصد؛ هزینه مستقیماً از سود محقق‌شده کم می‌شود؛ ترتیب بازسازی بر اساس زمان تراکنش است. این موارد نیازمند تأیید کسب‌وکار هستند.
8. فرضیات فاز ۸: تاریخچه موجود فقط قیمت گرم ۱۸ عیار (در حال حاضر حدود ۶ روز با فاصله عمدتاً ساعتی) است؛ تاریخچه سکه/ارز/تورم موجود نیست؛ بازده خالص با هزینه‌های فعلی خرید/فروش محاسبه می‌شود؛ شبیه‌سازی خرید یک‌جاست (نه DCA)؛ شکاف داده بیش از ۲ ساعت است و درون‌یابی نمی‌شود؛ تقویم شمسی با آفست ثابت تهران `+03:30` است؛ حباب سکه امامی یک عکس لحظه‌ای است. این موارد نیازمند تأیید کسب‌وکار هستند.

## پوشش تست فعلی

- `engine.test.js`: ۲۱ تست سازگاری و صحت محاسبات پایه (همه پاس)
- `finance.test.mjs`: ۵۲ تست شامل نمونه‌های مستقل خرید/فروش/بودجه، مرزها/صفرها، گرد کردن، ریال/تومان، ارقام فارسی/عربی، تبدیل عیار، ضرایب تاریخ‌دار و سکه/پارسیان (همه پاس)
- `phase6.test.mjs`: ۱۰۴ تست شامل نمونه‌های مرجع مستقل برای ماشین‌حساب‌های فاز ۶، ورودی‌های نامعتبر، فرضیات و قرارداد رابط/مستندات (همه پاس)
- `phase7.test.mjs`: ۱۵۴ تست شامل نمونه‌های مرجع مستقل سبد/میانگین موزون/سود محقق‌شده و نشده/انتقال/هزینه/فاکتور، رد فروش بیش از موجودی و ورود تکراری، قفل PIN، خروجی و بازیابی روی محیط خالی و پشتیبان رمزگذاری‌شده (همه پاس)
- `phase8.test.mjs`: ۱۲۰ تست شامل تقویم شمسی/مرز تهران، بازه/لنگر/محدودیت تاریخچه، شکاف/قطعه، آمار و افت، بازده ناخالص/خالص، نقاط معامله، شبیه‌سازی، حباب و داده واقعی `data/history.json` (همه پاس)
