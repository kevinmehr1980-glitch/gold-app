<?php
// تاریخ اولین اجرای تریال برای هر دستگاه. مسیر روی هاست: /goldyab/trial.php
header('Access-Control-Allow-Origin: https://kevinmehr1980-glitch.github.io');
header('Content-Type: application/json');
header('Cache-Control: no-store');

$id = $_POST['id'] ?? '';
if (!is_string($id) || !preg_match('/^[0-9a-f]{8,64}$/D', $id)) {
    http_response_code(400);
    exit('{"error":"bad id"}');
}
$age = max(0, min((int) ($_POST['age'] ?? 0), 365 * 86400 * 1000));
$now = (int) (microtime(true) * 1000);

// دیتابیس بیرون از پوشه عمومی سایت
$file = getenv('TRIAL_DB') ?: dirname($_SERVER['DOCUMENT_ROOT']) . '/goldyab_trial.sqlite';
$db = new PDO('sqlite:' . $file);
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$db->setAttribute(PDO::ATTR_TIMEOUT, 5);
$db->exec('CREATE TABLE IF NOT EXISTS trial (id TEXT PRIMARY KEY, start INTEGER NOT NULL)');
$key = hash('sha256', $id);
$db->prepare('INSERT OR IGNORE INTO trial VALUES (?, ?)')->execute([$key, $now - $age]);
$q = $db->prepare('SELECT start FROM trial WHERE id = ?');
$q->execute([$key]);
echo json_encode(['start' => (int) $q->fetchColumn(), 'now' => $now]);
