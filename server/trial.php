<?php
// تاریخ اولین اجرای تریال برای هر دستگاه. مسیر روی هاست: /goldyab/trial.php
declare(strict_types=1);
header('Access-Control-Allow-Origin: https://kevinmehr1980-glitch.github.io');
header('Vary: Origin');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header('Permissions-Policy: geolocation=(), microphone=(), camera=()');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}
if ($method !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    exit('{"error":"method_not_allowed"}');
}
$length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
if ($length > 4096) {
    http_response_code(413);
    exit('{"error":"too_large"}');
}

$id = $_POST['id'] ?? '';
if (!is_string($id) || !preg_match('/^[0-9a-f]{8,64}$/D', $id)) {
    http_response_code(400);
    exit('{"error":"bad id"}');
}
$age = max(0, min((int) ($_POST['age'] ?? 0), 365 * 86400 * 1000));
$now = (int) (microtime(true) * 1000);

try {
    // دیتابیس بیرون از پوشه عمومی سایت
    $file = getenv('TRIAL_DB') ?: dirname($_SERVER['DOCUMENT_ROOT']) . '/goldyab_trial.sqlite';
    $db = new PDO('sqlite:' . $file);
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->setAttribute(PDO::ATTR_TIMEOUT, 5);
    $db->exec('CREATE TABLE IF NOT EXISTS trial (id TEXT PRIMARY KEY, start INTEGER NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS trial_rate (bucket TEXT NOT NULL, window_start INTEGER NOT NULL, hits INTEGER NOT NULL, PRIMARY KEY (bucket, window_start))');

    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $bucket = hash('sha256', $ip);
    $nowSec = (int) floor($now / 1000);
    $window = 60;
    $limit = 60;
    $windowStart = intdiv($nowSec, $window) * $window;
    $db->prepare('INSERT OR IGNORE INTO trial_rate (bucket, window_start, hits) VALUES (?, ?, 0)')
        ->execute([$bucket, $windowStart]);
    $db->prepare('UPDATE trial_rate SET hits = hits + 1 WHERE bucket = ? AND window_start = ?')
        ->execute([$bucket, $windowStart]);
    $rateQuery = $db->prepare('SELECT hits FROM trial_rate WHERE bucket = ? AND window_start = ?');
    $rateQuery->execute([$bucket, $windowStart]);
    $hits = (int) $rateQuery->fetchColumn();
    if ($hits > $limit) {
        header('Retry-After: ' . max(1, $window - ($nowSec - $windowStart)));
        http_response_code(429);
        exit('{"error":"rate_limited"}');
    }
    if (($hits % 25) === 1) {
        $db->prepare('DELETE FROM trial_rate WHERE window_start < ?')->execute([$windowStart - 2 * $window]);
    }

    $key = hash('sha256', $id);
    $db->prepare('INSERT OR IGNORE INTO trial VALUES (?, ?)')->execute([$key, $now - $age]);
    $q = $db->prepare('SELECT start FROM trial WHERE id = ?');
    $q->execute([$key]);
    echo json_encode(['start' => (int) $q->fetchColumn(), 'now' => $now]);
} catch (Throwable $error) {
    error_log('goldyab trial error: ' . $error->getMessage());
    http_response_code(503);
    exit('{"error":"trial_unavailable"}');
}
