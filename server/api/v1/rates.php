<?php
// GET /api/v1/rates.php — آخرین نرخ هر دارایی با منبع، واحد، زمان، اختلاف و وضعیت تازگی
declare(strict_types=1);

require_once __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/market.php';

goldyab_require_method('GET');
goldyab_rate_limit('rates');
$now = (int) floor(microtime(true) * 1000);
$rules = goldyab_asset_rules();

$symbols = null;
if (isset($_GET['symbols']) && is_string($_GET['symbols']) && trim($_GET['symbols']) !== '') {
    $parts = array_values(array_unique(array_filter(array_map('trim', explode(',', $_GET['symbols'])), fn($s) => $s !== '')));
    if (!$parts || count($parts) > count($rules)) {
        goldyab_error(400, 'bad_symbols');
        exit;
    }
    foreach ($parts as $symbol) {
        if (!isset($rules[$symbol])) {
            goldyab_error(400, 'bad_symbols');
            exit;
        }
    }
    $symbols = $parts;
}

try {
    $db = goldyab_db();
    $market = goldyab_market_status($db, $now);
    $sql = 'SELECT r.symbol, r.value, r.unit, r.source, r.source_time, r.fetched_at, r.prev_value, r.prev_at, a.title
            FROM rates r JOIN assets a ON a.symbol = r.symbol';
    $params = [];
    if ($symbols !== null) {
        $placeholders = implode(',', array_fill(0, count($symbols), '?'));
        $sql .= ' WHERE r.symbol IN (' . $placeholders . ')';
        $params = $symbols;
    }
    $sql .= ' ORDER BY a.sort_order ASC, r.symbol ASC';
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
} catch (Throwable $error) {
    error_log('goldyab rates api error: ' . $error->getMessage());
    goldyab_error(503, 'rates_unavailable');
    exit;
}

$rates = [];
foreach ($rows as $row) {
    $symbol = (string) $row['symbol'];
    $rule = $rules[$symbol] ?? null;
    $value = (float) $row['value'];
    $prev = $row['prev_value'] === null ? null : (float) $row['prev_value'];
    $change = $prev === null ? null : round($value - $prev, 4);
    $changePct = ($prev !== null && $prev != 0.0) ? round((($value - $prev) / $prev) * 100, 4) : null;
    $sourceTime = (int) $row['source_time'];
    $fetchedAt = (int) $row['fetched_at'];
    $rates[$symbol] = [
        'symbol' => $symbol,
        'title' => (string) ($row['title'] ?? ($rule['title'] ?? $symbol)),
        'unit' => (string) $row['unit'],
        'value' => $value,
        'source' => (string) $row['source'],
        'sourceTime' => $sourceTime,
        'sourceTimeIso' => goldyab_ms_to_iso($sourceTime),
        'fetchedAt' => $fetchedAt,
        'prevValue' => $prev,
        'change' => $change,
        'changePct' => $changePct,
        'stale' => !goldyab_time_acceptable($sourceTime, $now),
        'alertFresh' => goldyab_time_alert_fresh($sourceTime, $now),
    ];
}

goldyab_send_json([
    'apiVersion' => 'v1',
    'generatedAt' => $now,
    'baseCurrency' => 'toman',
    'market' => $market,
    'rates' => (object) $rates,
], 200, 60);
