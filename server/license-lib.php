<?php
// کتابخانه مشترک مجوز امضاشده و مدیریت اشتراک/تریال (فاز ۵) — بدون وابستگی به وب
declare(strict_types=1);

const GOLDYAB_LICENSE_TOKEN_PREFIX = 'gl1';
const GOLDYAB_LICENSE_VERSION = 1;
const GOLDYAB_LICENSE_TYP = 'goldyab-license';
const GOLDYAB_LICENSE_MIN_TIME = 1577836800000; // 2020-01-01
const GOLDYAB_LICENSE_MAX_TIME = 4102444800000; // 2100-01-01
const GOLDYAB_LICENSE_MAX_GRACE_MS = 2592000000; // 30 روز
const GOLDYAB_LICENSE_DAY_MS = 86400000;

function goldyab_license_normalize_did(string $id): ?string {
    $value = strtolower(trim($id));
    return preg_match('/^[0-9a-f]{8,64}$/D', $value) ? $value : null;
}

function goldyab_license_normalize_code(string $code): ?string {
    $value = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code) ?? '');
    return preg_match('/^GL[0-9A-F]{24}$/D', $value) ? $value : null;
}

function goldyab_license_format_code(string $canonical): string {
    $hex = substr($canonical, 2);
    return 'GL-' . implode('-', str_split($hex, 6));
}

function goldyab_license_generate_code(): string {
    return goldyab_license_format_code('GL' . strtoupper(bin2hex(random_bytes(12))));
}

function goldyab_license_code_hash(string $code): ?string {
    $canonical = goldyab_license_normalize_code($code);
    return $canonical === null ? null : hash('sha256', $canonical);
}

function goldyab_license_normalize_transfer_token(string $token): ?string {
    $value = strtolower(trim($token));
    return preg_match('/^[0-9a-f]{32}$/D', $value) ? $value : null;
}

function goldyab_license_generate_transfer_token(): string {
    return bin2hex(random_bytes(16));
}

function goldyab_license_base64url(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function goldyab_license_device_key(string $did): string {
    return hash('sha256', $did);
}

function goldyab_license_build_claims(string $plan, string $lid, string $sub, int $exp, int $graceSeconds, int $iat): array {
    if (($plan !== 'trial' && $plan !== 'full')
        || $lid === '' || !preg_match('/^[A-Za-z0-9:_-]{4,128}$/D', $lid)
        || !preg_match('/^[0-9a-f]{64}$/D', $sub)
        || $iat < GOLDYAB_LICENSE_MIN_TIME || $iat > GOLDYAB_LICENSE_MAX_TIME
        || $exp < GOLDYAB_LICENSE_MIN_TIME || $exp > GOLDYAB_LICENSE_MAX_TIME
        || $graceSeconds < 0 || $graceSeconds * 1000 > GOLDYAB_LICENSE_MAX_GRACE_MS) {
        throw new InvalidArgumentException('invalid_license_claims');
    }
    return [
        'v' => GOLDYAB_LICENSE_VERSION,
        'typ' => GOLDYAB_LICENSE_TYP,
        'plan' => $plan,
        'lid' => $lid,
        'sub' => $sub,
        'iat' => $iat,
        'exp' => $exp,
        'graceMs' => $graceSeconds * 1000,
    ];
}

function goldyab_license_sign_token(array $claims, $privateKey): string {
    $json = json_encode($claims, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if ($json === false) throw new RuntimeException('license_claims_encode_failed');
    $segment = GOLDYAB_LICENSE_TOKEN_PREFIX . '.' . goldyab_license_base64url($json);
    $signature = '';
    if (!openssl_sign($segment, $signature, $privateKey, OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('license_sign_failed');
    }
    return $segment . '.' . goldyab_license_base64url($signature);
}

function goldyab_license_state(?int $expiresAt, ?int $revokedAt, int $now): string {
    if ($revokedAt !== null) return 'revoked';
    if ($expiresAt === null) return 'pending';
    return $now >= $expiresAt ? 'expired' : 'active';
}

function goldyab_license_parse_days($value, int $max = 3650): ?int {
    if (is_int($value)) $days = $value;
    elseif (is_string($value) && preg_match('/^\d+$/D', trim($value))) $days = (int) trim($value);
    else return null;
    return ($days >= 1 && $days <= $max) ? $days : null;
}

function goldyab_license_transfer_expiry(int $now, $hours): ?int {
    if (is_int($hours)) $h = $hours;
    elseif (is_string($hours) && preg_match('/^\d+$/D', trim($hours))) $h = (int) trim($hours);
    else return null;
    if ($h < 1 || $h > 168) return null;
    return $now + $h * 3600 * 1000;
}

function goldyab_license_config(): array {
    static $cache = null;
    if ($cache !== null) return $cache;
    $defaults = [
        'db_file' => getenv('GOLDYAB_LICENSE_DB') ?: getenv('TRIAL_DB') ?: null,
        'private_key_file' => getenv('GOLDYAB_LICENSE_PRIVATE_KEY_FILE') ?: null,
        'private_key' => getenv('GOLDYAB_LICENSE_PRIVATE_KEY') ?: null,
        'trial_days' => 3,
        'trial_grace_seconds' => 86400,
        'full_grace_seconds' => 259200,
        'allowed_origin' => 'https://kevinmehr1980-glitch.github.io',
    ];
    $configFile = getenv('GOLDYAB_LICENSE_CONFIG') ?: null;
    if ($configFile === null && !empty($_SERVER['DOCUMENT_ROOT'])) {
        $configFile = dirname((string) $_SERVER['DOCUMENT_ROOT']) . '/goldyab-license-config.php';
    }
    if ($configFile === null && empty($_SERVER['DOCUMENT_ROOT'])) {
        $candidate = dirname(__DIR__, 2) . '/goldyab-license-config.php';
        if (is_file($candidate)) $configFile = $candidate;
    }
    if ($configFile !== null && is_file($configFile)) {
        $loaded = require $configFile;
        if (is_array($loaded)) $defaults = array_merge($defaults, $loaded);
    }
    $baseDir = !empty($_SERVER['DOCUMENT_ROOT'])
        ? dirname((string) $_SERVER['DOCUMENT_ROOT'])
        : dirname(__DIR__, 2);
    if ($configFile !== null && is_file($configFile)) {
        $configDir = dirname($configFile);
    } else {
        $configDir = $baseDir;
    }
    if (empty($defaults['db_file'])) $defaults['db_file'] = $configDir . '/goldyab_trial.sqlite';
    if (empty($defaults['private_key_file'])) $defaults['private_key_file'] = $configDir . '/goldyab-license-private.pem';
    $defaults['db_file'] = (string) $defaults['db_file'];
    $defaults['private_key_file'] = (string) $defaults['private_key_file'];
    $defaults['private_key'] = is_string($defaults['private_key']) ? $defaults['private_key'] : '';
    $defaults['trial_days'] = max(1, min(365, (int) $defaults['trial_days']));
    $defaults['trial_grace_seconds'] = max(0, min(2592000, (int) $defaults['trial_grace_seconds']));
    $defaults['full_grace_seconds'] = max(0, min(2592000, (int) $defaults['full_grace_seconds']));
    $origin = is_string($defaults['allowed_origin']) ? trim($defaults['allowed_origin']) : '';
    if ($origin === '' || !str_starts_with($origin, 'https://')) $origin = 'https://kevinmehr1980-glitch.github.io';
    $defaults['allowed_origin'] = $origin;
    $cache = $defaults;
    return $cache;
}

function goldyab_license_private_key(array $config) {
    if (!empty($config['private_key'])) {
        $pem = (string) $config['private_key'];
    } else {
        $file = (string) $config['private_key_file'];
        $pem = is_file($file) ? @file_get_contents($file) : false;
    }
    if (!is_string($pem) || trim($pem) === '') {
        throw new RuntimeException('license_private_key_missing');
    }
    $key = openssl_pkey_get_private($pem);
    if ($key === false) throw new RuntimeException('license_private_key_invalid');
    return $key;
}

function goldyab_license_db(array $config): PDO {
    $db = new PDO('sqlite:' . $config['db_file']);
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->setAttribute(PDO::ATTR_TIMEOUT, 5);
    $db->exec('CREATE TABLE IF NOT EXISTS trial (id TEXT PRIMARY KEY, start INTEGER NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS licenses (
        id TEXT PRIMARY KEY,
        code_hash TEXT NOT NULL UNIQUE,
        plan TEXT NOT NULL DEFAULT \'full\',
        duration_days INTEGER NOT NULL,
        expires_at INTEGER,
        device_key TEXT,
        revoked_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        transfer_hash TEXT,
        transfer_expires_at INTEGER
    )');
    $db->exec('CREATE INDEX IF NOT EXISTS idx_licenses_device ON licenses(device_key)');
    $db->exec('CREATE TABLE IF NOT EXISTS license_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        license_id TEXT NOT NULL,
        action TEXT NOT NULL,
        at INTEGER NOT NULL,
        detail TEXT
    )');
    $db->exec('CREATE TABLE IF NOT EXISTS license_rate (
        bucket TEXT NOT NULL,
        window_start INTEGER NOT NULL,
        hits INTEGER NOT NULL,
        PRIMARY KEY (bucket, window_start)
    )');
    $db->exec('CREATE TABLE IF NOT EXISTS license_displaced (
        device_key TEXT PRIMARY KEY,
        license_id TEXT NOT NULL,
        moved_at INTEGER NOT NULL
    )');
    return $db;
}

function goldyab_license_log_event(PDO $db, string $licenseId, string $action, int $now, string $detail = ''): void {
    $stmt = $db->prepare('INSERT INTO license_events (license_id, action, at, detail) VALUES (?, ?, ?, ?)');
    $stmt->execute([$licenseId, $action, $now, $detail]);
}
