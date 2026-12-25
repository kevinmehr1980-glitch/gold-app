<?php
// وضعیت بازار/تعطیلی بر پایه تاریخ تهران، جمعه، تعطیلات ثبت‌شده و بستن دستی
declare(strict_types=1);

function goldyab_tehran_context(int $nowMs): array {
    $zone = new DateTimeZone('Asia/Tehran');
    $date = (new DateTimeImmutable('@' . (int) floor($nowMs / 1000)))->setTimezone($zone);
    return [
        'date' => $date->format('Y-m-d'),
        'dayOfWeek' => (int) $date->format('N'), // 1=دوشنبه ... 5=جمعه ... 7=یکشنبه
    ];
}

function goldyab_market_state(int $nowMs, bool $manualClosed, ?string $manualReason, ?string $holidayReason): array {
    $ctx = goldyab_tehran_context($nowMs);
    $friday = $ctx['dayOfWeek'] === 5;
    $holiday = $holidayReason !== null && trim($holidayReason) !== '';
    $closed = $friday || $holiday || $manualClosed;
    $reason = null;
    if ($closed) {
        if ($manualClosed && $manualReason !== null && trim($manualReason) !== '') $reason = trim($manualReason);
        elseif ($manualClosed) $reason = 'بستن دستی بازار';
        elseif ($holiday) $reason = trim((string) $holidayReason);
        else $reason = 'تعطیلی هفتگی';
    }
    return [
        'closed' => $closed,
        'reason' => $reason,
        'date' => $ctx['date'],
        'dayOfWeek' => $ctx['dayOfWeek'],
        'friday' => $friday,
        'holiday' => $holiday,
        'manual' => $manualClosed,
    ];
}

function goldyab_market_status(PDO $db, ?int $nowMs = null): array {
    $now = $nowMs === null ? (int) floor(microtime(true) * 1000) : $nowMs;
    $ctx = goldyab_tehran_context($now);
    $manualClosed = false;
    $manualReason = null;
    $q = $db->prepare('SELECT manually_closed, reason FROM market_status WHERE id = 1');
    $q->execute();
    $row = $q->fetch();
    if ($row) {
        $manualClosed = (int) $row['manually_closed'] === 1;
        $manualReason = $row['reason'] === null ? null : (string) $row['reason'];
    }
    $holidayReason = null;
    $h = $db->prepare('SELECT reason FROM market_holidays WHERE holiday_date = ?');
    $h->execute([$ctx['date']]);
    $holiday = $h->fetch();
    if ($holiday) $holidayReason = (string) $holiday['reason'];
    return goldyab_market_state($now, $manualClosed, $manualReason, $holidayReason);
}
