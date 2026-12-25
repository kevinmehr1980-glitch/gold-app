<?php
// دریافت دسته‌ای نرخ و ثبت در MariaDB — CLI یا HTTP با توکن محیطی X-Ingest-Token
declare(strict_types=1);

require_once __DIR__ . '/lib/bootstrap.php';
require_once __DIR__ . '/lib/ingest-lib.php';

$cli = goldyab_is_cli();
if (!$cli) {
    goldyab_require_method('POST');
    goldyab_require_admin();
}

$raw = null;
if ($cli) {
    $file = null;
    foreach (array_slice($argv ?? [], 1) as $arg) {
        if (strpos($arg, '--file=') === 0) {
            $file = substr($arg, 7);
        } elseif ($arg !== '' && $arg[0] !== '-') {
            $file = $arg;
            break;
        }
    }
    if ($file !== null) {
        if (!is_file($file) || !is_readable($file)) {
            fwrite(STDERR, "input file not readable\n");
            exit(1);
        }
        $raw = file_get_contents($file);
    } else {
        $raw = stream_get_contents(STDIN);
    }
} else {
    $raw = file_get_contents('php://input');
}

if (!is_string($raw) || trim($raw) === '') {
    if (!$cli) { goldyab_error(400, 'empty_body'); exit; }
    fwrite(STDERR, "empty input\n");
    exit(1);
}
$payload = json_decode($raw, true);
if (json_last_error() !== JSON_ERROR_NONE) {
    if (!$cli) { goldyab_error(400, 'invalid_json'); exit; }
    fwrite(STDERR, "invalid json\n");
    exit(1);
}

$nowMs = (int) floor(microtime(true) * 1000);
$historyDays = 30;
$envDays = goldyab_setting('history_days', 'GOLDYAB_HISTORY_DAYS');
if ($envDays !== null && is_numeric($envDays)) {
    $historyDays = max(1, min(365, (int) $envDays));
}

try {
    $db = goldyab_db();
    $summary = goldyab_ingest_apply($db, $payload, $nowMs, $historyDays);
} catch (Throwable $error) {
    error_log('goldyab ingest error: ' . $error->getMessage());
    if (!$cli) { goldyab_error(503, 'db_unavailable'); exit; }
    fwrite(STDERR, "db unavailable\n");
    exit(1);
}

if (!$cli) {
    $status = in_array($summary['status'] ?? '', ['ok', 'partial', 'rejected'], true) ? 200 : 500;
    goldyab_send_json($summary, $status, 0);
    exit;
}

echo json_encode($summary, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
if (($summary['status'] ?? '') === 'ok') exit(0);
if (($summary['status'] ?? '') === 'partial') exit(2);
exit(1);
