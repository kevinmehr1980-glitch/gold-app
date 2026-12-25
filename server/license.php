<?php
// صدور/تمدید/فعال‌سازی/انتقال مجوز امضاشده (فاز ۵) — مسیر پیشنهادی روی هاست: /goldyab/license.php
declare(strict_types=1);
require __DIR__ . '/license-lib.php';

$config = goldyab_license_config();
header('Access-Control-Allow-Origin: ' . $config['allowed_origin']);
header('Vary: Origin');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header('Permissions-Policy: geolocation=(), microphone=(), camera=()');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

function goldyab_license_respond(int $status, array $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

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

$did = goldyab_license_normalize_did((string) ($_POST['id'] ?? ''));
if ($did === null) goldyab_license_respond(400, ['error' => 'bad_id']);
$action = (string) ($_POST['action'] ?? 'status');
if (!in_array($action, ['status', 'activate', 'transfer'], true)) {
    goldyab_license_respond(400, ['error' => 'bad_action']);
}
$now = (int) (microtime(true) * 1000);

try {
    $db = goldyab_license_db($config);
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $bucket = hash('sha256', $ip);
    $nowSec = intdiv($now, 1000);
    $window = 60;
    $limit = 60;
    $windowStart = intdiv($nowSec, $window) * $window;
    $db->prepare('INSERT OR IGNORE INTO license_rate (bucket, window_start, hits) VALUES (?, ?, 0)')
        ->execute([$bucket, $windowStart]);
    $db->prepare('UPDATE license_rate SET hits = hits + 1 WHERE bucket = ? AND window_start = ?')
        ->execute([$bucket, $windowStart]);
    $rateQuery = $db->prepare('SELECT hits FROM license_rate WHERE bucket = ? AND window_start = ?');
    $rateQuery->execute([$bucket, $windowStart]);
    $hits = (int) $rateQuery->fetchColumn();
    if ($hits > $limit) {
        header('Retry-After: ' . max(1, $window - ($nowSec - $windowStart)));
        http_response_code(429);
        exit('{"error":"rate_limited"}');
    }
    if (($hits % 25) === 1) {
        $db->prepare('DELETE FROM license_rate WHERE window_start < ?')->execute([$windowStart - 2 * $window]);
    }

    $privateKey = goldyab_license_private_key($config);
    $deviceKey = goldyab_license_device_key($did);
    $durationMs = GOLDYAB_LICENSE_DAY_MS;

    $issue = function (string $plan, string $lid, string $sub, int $expiresAt) use ($config, $privateKey, $now): string {
        $grace = $plan === 'trial' ? (int) $config['trial_grace_seconds'] : (int) $config['full_grace_seconds'];
        $claims = goldyab_license_build_claims($plan, $lid, $sub, $expiresAt, $grace, $now);
        return goldyab_license_sign_token($claims, $privateKey);
    };
    $boundResult = function (array $license, string $state) use ($issue, $deviceKey, $now): array {
        $expiresAt = (int) $license['expires_at'];
        return [
            'ok' => true,
            'now' => $now,
            'state' => $state,
            'license' => $issue('full', (string) $license['id'], $deviceKey, $expiresAt),
        ];
    };

    if ($action === 'activate' || $action === 'transfer') {
        $code = goldyab_license_normalize_code((string) ($_POST['code'] ?? ''));
        $codeHash = $code === null ? null : goldyab_license_code_hash($code);
        if ($codeHash === null) goldyab_license_respond(400, ['error' => 'bad_code']);
        $stmt = $db->prepare('SELECT * FROM licenses WHERE code_hash = ?');
        $stmt->execute([$codeHash]);
        $license = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$license) goldyab_license_respond(404, ['error' => 'not_found']);
        if ($license['revoked_at'] !== null) goldyab_license_respond(403, ['error' => 'revoked']);

        if ($action === 'transfer') {
            $transfer = goldyab_license_normalize_transfer_token((string) ($_POST['transfer_token'] ?? ''));
            $storedHash = is_string($license['transfer_hash']) ? $license['transfer_hash'] : '';
            $transferExp = $license['transfer_expires_at'] === null ? 0 : (int) $license['transfer_expires_at'];
            if ($transfer === null || $storedHash === ''
                || !hash_equals($storedHash, hash('sha256', $transfer))
                || $transferExp <= $now) {
                goldyab_license_respond(403, ['error' => 'invalid_transfer']);
            }
            $expiresAt = $license['expires_at'] === null
                ? $now + (int) $license['duration_days'] * $durationMs
                : (int) $license['expires_at'];
            $previousKey = is_string($license['device_key']) ? $license['device_key'] : '';
            $db->prepare('UPDATE licenses SET device_key = ?, expires_at = ?, transfer_hash = NULL, transfer_expires_at = NULL, updated_at = ? WHERE id = ?')
                ->execute([$deviceKey, $expiresAt, $now, $license['id']]);
            $db->prepare('DELETE FROM license_displaced WHERE device_key = ?')->execute([$deviceKey]);
            if ($previousKey !== '' && $previousKey !== $deviceKey) {
                $db->prepare('INSERT OR REPLACE INTO license_displaced (device_key, license_id, moved_at) VALUES (?, ?, ?)')
                    ->execute([$previousKey, $license['id'], $now]);
            }
            goldyab_license_log_event($db, (string) $license['id'], 'transfer', $now);
            $license['device_key'] = $deviceKey;
            $license['expires_at'] = $expiresAt;
            $state = goldyab_license_state($expiresAt, null, $now);
            goldyab_license_respond(200, $boundResult($license, $state));
        }

        if ($license['device_key'] === null || $license['device_key'] === $deviceKey) {
            $expiresAt = $license['expires_at'] === null
                ? $now + (int) $license['duration_days'] * $durationMs
                : (int) $license['expires_at'];
            $db->prepare('UPDATE licenses SET device_key = ?, expires_at = ?, updated_at = ? WHERE id = ?')
                ->execute([$deviceKey, $expiresAt, $now, $license['id']]);
            $db->prepare('DELETE FROM license_displaced WHERE device_key = ?')->execute([$deviceKey]);
            goldyab_license_log_event($db, (string) $license['id'], 'activate', $now);
            $license['device_key'] = $deviceKey;
            $license['expires_at'] = $expiresAt;
            $state = goldyab_license_state($expiresAt, null, $now);
            goldyab_license_respond(200, $boundResult($license, $state));
        }
        goldyab_license_respond(409, ['error' => 'device_mismatch']);
    }

    // action=status: ابتدا اشتراک متصل به دستگاه، در غیر این صورت تریال ۳ روزه
    $stmt = $db->prepare('SELECT * FROM licenses WHERE device_key = ? ORDER BY (revoked_at IS NULL) DESC, COALESCE(expires_at, 0) DESC, created_at DESC LIMIT 1');
    $stmt->execute([$deviceKey]);
    $license = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($license) {
        if ($license['revoked_at'] !== null) {
            goldyab_license_respond(200, ['ok' => true, 'now' => $now, 'state' => 'revoked', 'license' => null]);
        }
        $expiresAt = $license['expires_at'] === null
            ? $now + (int) $license['duration_days'] * $durationMs
            : (int) $license['expires_at'];
        if ($license['expires_at'] === null) {
            $db->prepare('UPDATE licenses SET expires_at = ?, updated_at = ? WHERE id = ?')
                ->execute([$expiresAt, $now, $license['id']]);
            $license['expires_at'] = $expiresAt;
        }
        $state = goldyab_license_state($expiresAt, null, $now);
        goldyab_license_respond(200, $boundResult($license, $state));
    }

    $displaced = $db->prepare('SELECT 1 FROM license_displaced WHERE device_key = ?');
    $displaced->execute([$deviceKey]);
    if ($displaced->fetchColumn() !== false) {
        goldyab_license_respond(409, ['error' => 'device_mismatch']);
    }

    $age = max(0, min((int) ($_POST['age'] ?? 0), 365 * 86400 * 1000));
    $db->prepare('INSERT OR IGNORE INTO trial (id, start) VALUES (?, ?)')->execute([$deviceKey, $now - $age]);
    $q = $db->prepare('SELECT start FROM trial WHERE id = ?');
    $q->execute([$deviceKey]);
    $start = (int) $q->fetchColumn();
    $trialMs = (int) $config['trial_days'] * $durationMs;
    $trialExpiresAt = $start + $trialMs;
    $trialState = $now < $trialExpiresAt ? 'trial' : 'trial_expired';
    $lid = 'trial-' . substr($deviceKey, 0, 16);
    goldyab_license_respond(200, [
        'ok' => true,
        'now' => $now,
        'state' => $trialState,
        'license' => $issue('trial', $lid, $deviceKey, $trialExpiresAt),
    ]);
} catch (Throwable $error) {
    error_log('goldyab license error: ' . $error->getMessage());
    http_response_code(503);
    exit('{"error":"license_unavailable"}');
}
