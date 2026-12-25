<?php
// GET /api/v1/history.php?symbol=gold18&hours=168 — تاریخچه ساعتی یک دارایی
declare(strict_types=1);

require_once __DIR__ . '/../lib/bootstrap.php';

goldyab_require_method('GET');
goldyab_rate_limit('history', 60);
$now = (int) floor(microtime(true) * 1000);
$rules = goldyab_asset_rules();

$symbol = isset($_GET['symbol']) && is_string($_GET['symbol']) ? trim($_GET['symbol']) : 'gold18';
if (!isset($rules[$symbol])) {
    goldyab_error(400, 'bad_symbol');
    exit;
}
$hoursRaw = $_GET['hours'] ?? '168';
if (!is_string($hoursRaw) || !preg_match('/^\d+$/D', $hoursRaw)) {
    goldyab_error(400, 'bad_hours');
    exit;
}
$hours = (int) $hoursRaw;
if ($hours < 1 || $hours > 720) {
    goldyab_error(400, 'bad_hours');
    exit;
}
$from = $now - $hours * 3600000;

try {
    $db = goldyab_db();
    $stmt = $db->prepare('SELECT observed_at, value FROM rate_history
        WHERE symbol = ? AND observed_at >= ? AND observed_at <= ?
        ORDER BY observed_at ASC');
    $stmt->execute([$symbol, $from, $now + GOLDYAB_MAX_FUTURE_MS]);
    $points = [];
    foreach ($stmt->fetchAll() as $row) {
        $points[] = [(int) $row['observed_at'], (float) $row['value']];
    }
} catch (Throwable $error) {
    error_log('goldyab history api error: ' . $error->getMessage());
    goldyab_error(503, 'history_unavailable');
    exit;
}

goldyab_send_json([
    'apiVersion' => 'v1',
    'generatedAt' => $now,
    'symbol' => $symbol,
    'unit' => $rules[$symbol]['unit'],
    'hours' => $hours,
    'from' => $from,
    'to' => $now,
    'points' => $points,
], 200, 60);
