<?php
// GET /api/v1/health.php — بررسی سلامت سرویس و اتصال DB بدون داده حساس
declare(strict_types=1);

require_once __DIR__ . '/../lib/bootstrap.php';

goldyab_require_method('GET');
goldyab_rate_limit('health', 240);
$now = (int) floor(microtime(true) * 1000);

try {
    $db = goldyab_db();
    $db->query('SELECT 1')->fetchColumn();
    goldyab_send_json(['ok' => true, 'apiVersion' => 'v1', 'time' => $now, 'db' => 'ok'], 200, 0);
} catch (Throwable $error) {
    error_log('goldyab health error: ' . $error->getMessage());
    goldyab_send_json(['ok' => false, 'apiVersion' => 'v1', 'time' => $now, 'db' => 'unavailable'], 503, 0);
}
