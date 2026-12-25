<?php
// مدیریت تعطیلات و بستن دستی بازار — فقط CLI
declare(strict_types=1);

require_once __DIR__ . '/lib/bootstrap.php';
require_once __DIR__ . '/lib/market.php';

if (!goldyab_is_cli()) {
    goldyab_error(403, 'forbidden');
    exit;
}

function goldyab_market_fail(string $message): void {
    fwrite(STDERR, $message . "\n");
    exit(1);
}

function goldyab_valid_date(string $value): bool {
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value)) return false;
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value, new DateTimeZone('UTC'));
    return $date !== false && $date->format('Y-m-d') === $value;
}

$args = array_slice($argv ?? [], 1);
$command = $args[0] ?? 'list';
$nowMs = (int) floor(microtime(true) * 1000);

try {
    $db = goldyab_db();
    if ($command === 'list') {
        $status = goldyab_market_status($db, $nowMs);
        $holidays = $db->query('SELECT holiday_date, reason FROM market_holidays ORDER BY holiday_date ASC')->fetchAll();
        echo json_encode(['ok' => true, 'market' => $status, 'holidays' => $holidays], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
        exit(0);
    }
    if ($command === 'close') {
        $reason = trim(implode(' ', array_slice($args, 1)));
        if ($reason === '') $reason = 'بستن دستی بازار';
        $stmt = $db->prepare('INSERT INTO market_status (id, manually_closed, reason) VALUES (1, 1, ?)
            ON DUPLICATE KEY UPDATE manually_closed = VALUES(manually_closed), reason = VALUES(reason)');
        $stmt->execute([$reason]);
        echo json_encode(['ok' => true, 'manuallyClosed' => true, 'reason' => $reason], JSON_UNESCAPED_UNICODE) . "\n";
        exit(0);
    }
    if ($command === 'open') {
        $stmt = $db->prepare('INSERT INTO market_status (id, manually_closed, reason) VALUES (1, 0, NULL)
            ON DUPLICATE KEY UPDATE manually_closed = VALUES(manually_closed), reason = NULL');
        $stmt->execute();
        echo json_encode(['ok' => true, 'manuallyClosed' => false], JSON_UNESCAPED_UNICODE) . "\n";
        exit(0);
    }
    if ($command === 'add-holiday' || $command === 'remove-holiday') {
        $date = $args[1] ?? '';
        if (!goldyab_valid_date($date)) goldyab_market_fail('usage: market.php ' . $command . ' YYYY-MM-DD [reason]');
        if ($command === 'remove-holiday') {
            $stmt = $db->prepare('DELETE FROM market_holidays WHERE holiday_date = ?');
            $stmt->execute([$date]);
            echo json_encode(['ok' => true, 'removed' => $date], JSON_UNESCAPED_UNICODE) . "\n";
            exit(0);
        }
        $reason = trim(implode(' ', array_slice($args, 2)));
        if ($reason === '') $reason = 'تعطیل رسمی';
        $stmt = $db->prepare('INSERT INTO market_holidays (holiday_date, reason) VALUES (?, ?)
            ON DUPLICATE KEY UPDATE reason = VALUES(reason)');
        $stmt->execute([$date, $reason]);
        echo json_encode(['ok' => true, 'date' => $date, 'reason' => $reason], JSON_UNESCAPED_UNICODE) . "\n";
        exit(0);
    }
    goldyab_market_fail('unknown command: ' . $command);
} catch (Throwable $error) {
    error_log('goldyab market cli error: ' . $error->getMessage());
    goldyab_market_fail('operation failed');
}
