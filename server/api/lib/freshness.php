<?php
// قواعد مشترک تازگی و اعتبارسنجی — باید با freshness-core.js و Freshness.java یکسان بماند.
declare(strict_types=1);

const GOLDYAB_MAX_FUTURE_MS = 600000;        // ۱۰ دقیقه
const GOLDYAB_RATES_ACCEPT_MS = 43200000;    // ۱۲ ساعت
const GOLDYAB_ALERT_MAX_AGE_MS = 3600000;    // ۶۰ دقیقه

function goldyab_valid_number($value, float $min, float $max): bool {
    if (is_bool($value) || $value === null || !is_numeric($value)) return false;
    $number = (float) $value;
    return is_finite($number) && $number >= $min && $number <= $max;
}

function goldyab_time_acceptable(int $atMs, ?int $nowMs = null, int $maxAgeMs = GOLDYAB_RATES_ACCEPT_MS): bool {
    $now = $nowMs === null ? (int) floor(microtime(true) * 1000) : $nowMs;
    if ($atMs <= 0 || $now <= 0) return false;
    if ($atMs > $now + GOLDYAB_MAX_FUTURE_MS) return false;
    return $now - $atMs <= $maxAgeMs;
}

function goldyab_time_alert_fresh(int $atMs, ?int $nowMs = null): bool {
    return goldyab_time_acceptable($atMs, $nowMs, GOLDYAB_ALERT_MAX_AGE_MS);
}

function goldyab_parse_time_ms($value): ?int {
    if (is_int($value) || is_float($value)) {
        $number = (float) $value;
        if (!is_finite($number) || $number <= 0) return null;
        // زمان‌های عددی باید میلی‌ثانیه باشند (بعد از سال ۲۰۰۰)
        if ($number < 946684800000 || $number > 4102444800000) return null;
        return (int) round($number);
    }
    if (!is_string($value) || trim($value) === '') return null;
    try {
        $date = new DateTimeImmutable(trim($value), new DateTimeZone('UTC'));
        return (int) $date->format('U') * 1000 + (int) $date->format('v');
    } catch (Throwable $error) {
        return null;
    }
}

function goldyab_ms_to_iso(int $ms): string {
    return gmdate('Y-m-d\TH:i:s\Z', (int) floor($ms / 1000));
}

// نمادها، عنوان، واحد و بازه مجاز هر دارایی — هم‌ارز RANGES در freshness-core.js و Freshness.java
function goldyab_asset_rules(): array {
    return [
        'gold18' => ['title' => 'طلای ۱۸ عیار', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e9, 'sort' => 10, 'alertable' => true],
        'mithqal' => ['title' => 'مظنه', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e10, 'sort' => 20, 'alertable' => false],
        'usd' => ['title' => 'دلار', 'unit' => 'toman', 'min' => 1e5, 'max' => 1e7, 'sort' => 30, 'alertable' => false],
        'usd_buy' => ['title' => 'خرید دلار', 'unit' => 'toman', 'min' => 1e5, 'max' => 1e7, 'sort' => 31, 'alertable' => false],
        'eur' => ['title' => 'یورو', 'unit' => 'toman', 'min' => 1e5, 'max' => 1e7, 'sort' => 40, 'alertable' => false],
        'gbp' => ['title' => 'پوند', 'unit' => 'toman', 'min' => 1e5, 'max' => 1e7, 'sort' => 50, 'alertable' => false],
        'aed' => ['title' => 'درهم', 'unit' => 'toman', 'min' => 1e4, 'max' => 1e7, 'sort' => 60, 'alertable' => false],
        'coin_emami' => ['title' => 'سکه امامی', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 70, 'alertable' => true],
        'coin_emami_buy' => ['title' => 'خرید سکه امامی', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 71, 'alertable' => false],
        'coin_bahar' => ['title' => 'سکه بهار آزادی', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 80, 'alertable' => false],
        'coin_bahar_buy' => ['title' => 'خرید سکه بهار آزادی', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 81, 'alertable' => false],
        'coin_half' => ['title' => 'نیم سکه', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 90, 'alertable' => false],
        'coin_half_buy' => ['title' => 'خرید نیم سکه', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 91, 'alertable' => false],
        'coin_quarter' => ['title' => 'ربع سکه', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 100, 'alertable' => false],
        'coin_quarter_buy' => ['title' => 'خرید ربع سکه', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 101, 'alertable' => false],
        'coin_gram' => ['title' => 'سکه گرمی', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 110, 'alertable' => false],
        'coin_gram_buy' => ['title' => 'خرید سکه گرمی', 'unit' => 'toman', 'min' => 1e6, 'max' => 1e11, 'sort' => 111, 'alertable' => false],
    ];
}

function goldyab_asset_rule(string $symbol): ?array {
    $rules = goldyab_asset_rules();
    return $rules[$symbol] ?? null;
}
