<?php
// تست‌های خالص PHP بدون DB — اجرا: php server/api/tests/pure-test.php
declare(strict_types=1);

require_once __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/market.php';
require_once __DIR__ . '/../lib/ingest-lib.php';

$pass = 0;
$fail = 0;
function check(string $name, bool $cond, string $detail = ''): void {
    global $pass, $fail;
    if ($cond) $pass++; else $fail++;
    echo ($cond ? 'PASS' : 'FAIL') . ' | ' . $name . (!$cond && $detail !== '' ? ' | ' . $detail : '') . "\n";
}

$now = 1800000000000; // زمان ثابت برای تست
check('valid number in range', goldyab_valid_number(24846000, 1e6, 1e9));
check('valid number rejects out of range', !goldyab_valid_number(999, 1e6, 1e9));
check('valid number rejects non numeric', !goldyab_valid_number('abc', 1e6, 1e9));
check('valid number rejects bool', !goldyab_valid_number(true, 0, 10));

check('future tolerance 10 minutes', goldyab_time_acceptable($now + 10 * 60 * 1000, $now));
check('future beyond 10 minutes rejected', !goldyab_time_acceptable($now + 11 * 60 * 1000, $now));
check('12h accept boundary', goldyab_time_acceptable($now - 12 * 3600 * 1000, $now));
check('older than 12h rejected', !goldyab_time_acceptable($now - 12 * 3600 * 1000 - 1, $now));
check('alert fresh boundary 60m', goldyab_time_alert_fresh($now - 60 * 60 * 1000, $now));
check('alert stale after 60m', !goldyab_time_alert_fresh($now - 60 * 60 * 1000 - 1, $now));

check('parse ISO UTC ms', goldyab_parse_time_ms('2026-01-01T00:00:00Z') === 1767225600000);
check('parse numeric ms', goldyab_parse_time_ms(1767225600000.0) === 1767225600000);
check('parse invalid time is null', goldyab_parse_time_ms('not-a-date') === null);
check('parse seconds rejected', goldyab_parse_time_ms(1767225600) === null);

$fridayMs = 1767355200000;
$thursdayMs = 1767268800000;
$open = goldyab_market_state($thursdayMs, false, null, null);
check('Thursday Tehran is open', $open['closed'] === false && $open['dayOfWeek'] === 4 && $open['date'] === '2026-01-01');
$friday = goldyab_market_state($fridayMs, false, null, null);
check('Friday Tehran is closed', $friday['closed'] === true && $friday['dayOfWeek'] === 5 && $friday['reason'] === 'تعطیلی هفتگی');
$holiday = goldyab_market_state($thursdayMs, false, null, 'تعطیل رسمی تست');
check('registered holiday closes market', $holiday['closed'] === true && $holiday['reason'] === 'تعطیل رسمی تست');
$manual = goldyab_market_state($thursdayMs, true, 'بستن تست', 'تعطیل رسمی تست');
check('manual close has priority', $manual['closed'] === true && $manual['reason'] === 'بستن تست' && $manual['manual'] === true);
$reopened = goldyab_market_state($thursdayMs, false, null, null);
check('opening manual state resets closed', $reopened['closed'] === false);

$rules = goldyab_asset_rules();
check('asset rules cover 17 symbols', count($rules) === 17);
check('coin emami and gold18 are alertable', $rules['gold18']['alertable'] === true && $rules['coin_emami']['alertable'] === true);
check('all assets use toman unit', count(array_filter($rules, fn($r) => $r['unit'] !== 'toman')) === 0);

$atOk = $now - 5 * 60 * 1000;
$atIso = goldyab_ms_to_iso($atOk);
$sources = ['primary', 'backup-a'];
$canonical = [
    'source' => 'primary',
    'defaultAt' => $atIso,
    'rates' => [
        'gold18' => ['value' => 24846000, 'unit' => 'toman'],
        'mithqal' => ['value' => 26339200],
        'usd' => ['value' => 295000],
        'coin_emami' => ['value' => 253000000],
        'coin_gram' => ['value' => 10],
        'unknown_symbol_test' => ['value' => 10],
        'usd_buy' => ['value' => 295000, 'unit' => 'rial'],
        'eur' => ['value' => 100000, 'at' => goldyab_ms_to_iso($now - 13 * 3600 * 1000)],
        'gbp' => ['value' => 120000, 'source' => 'unknown-source'],
        'aed' => ['value' => 25000, 'at' => goldyab_ms_to_iso($now + 11 * 60 * 1000)],
    ],
];
$res = goldyab_normalize_payload($canonical, $now, $sources);
$acceptedSymbols = array_column($res['candidates'], 'symbol');
$rejectedMap = [];
foreach ($res['rejected'] as $item) $rejectedMap[$item['symbol']] = $item['reason'];
check('canonical accepts valid weights', $acceptedSymbols === ['gold18', 'mithqal', 'usd', 'coin_emami']);
check('out of range asset rejected', ($rejectedMap['coin_gram'] ?? '') === 'out_of_range');
check('unknown symbol rejected', ($rejectedMap['unknown_symbol_test'] ?? '') === 'unknown_symbol');
check('bad unit rejected', ($rejectedMap['usd_buy'] ?? '') === 'bad_unit');
check('stale asset rejected', ($rejectedMap['eur'] ?? '') === 'stale_or_future_time');
check('disabled/unknown source rejected', ($rejectedMap['gbp'] ?? '') === 'source_not_allowed');
check('future asset rejected', ($rejectedMap['aed'] ?? '') === 'stale_or_future_time');
check('source label kept', $res['sourceLabel'] === 'primary');

$appPayload = [
    'fetchedAt' => $atIso,
    'usd' => ['sell' => 295000, 'buy' => 294500],
    'gold18' => 24846000,
    'usd_buy' => 294000, // در فرمت اپ نادیده گرفته می‌شود چون از usd.buy پر می‌شود
    'emami' => ['sell' => 253000000, 'buy' => 252000000],
    'half' => ['sell' => 131000000, 'buy' => 999],
];
$appRes = goldyab_normalize_payload($appPayload, $now, $sources);
$appMap = [];
foreach ($appRes['candidates'] as $item) $appMap[$item['symbol']] = $item['value'];
check('app payload maps usd sell/buy', ($appMap['usd'] ?? null) === 295000.0 && ($appMap['usd_buy'] ?? null) === 294500.0);
check('app payload maps gold18 and coin_emami', ($appMap['gold18'] ?? null) === 24846000.0 && ($appMap['coin_emami'] ?? null) === 253000000.0);
check('app payload rejects invalid coin buy only', ($appMap['coin_half_buy'] ?? null) === null
    && ($appMap['coin_half'] ?? null) === 131000000.0);

check('rate limit allows up to limit', goldyab_rate_retry_after(120, 120, 100, 60, 60) === null);
check('rate limit retries after limit', goldyab_rate_retry_after(121, 120, 100, 60, 60) === 20);
check('rate limit unlimited when limit zero', goldyab_rate_retry_after(9999, 0, 100, 60, 60) === null);
check('rate limit retry at least one second', goldyab_rate_retry_after(2, 1, 119, 60, 60) === 1);

echo "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
