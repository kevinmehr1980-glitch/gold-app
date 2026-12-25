<?php
// زیرساخت مشترک API: محیط، DB، CORS، پاسخ JSON، کش ETag و مدیریت خطای امن
declare(strict_types=1);

require_once __DIR__ . '/freshness.php';

if (PHP_SAPI !== 'cli') {
    ini_set('display_errors', '0');
    ini_set('log_errors', '1');
    header_remove('X-Powered-By');
}

function goldyab_env(string $name, ?string $default = null): ?string {
    $value = getenv($name);
    if ($value === false) $value = $_ENV[$name] ?? $_SERVER[$name] ?? null;
    return ($value === null || $value === '') ? $default : (string) $value;
}

// فایل تنظیمات بیرون از public_html (برای DirectAdmin/هاست اشتراکی)؛ env اولویت دارد.
function goldyab_config(): array {
    static $config = null;
    if ($config !== null) return $config;
    $config = [];
    $path = goldyab_env('GOLDYAB_CONFIG_FILE');
    if (!$path) {
        $candidates = [];
        $docroot = $_SERVER['DOCUMENT_ROOT'] ?? '';
        if (is_string($docroot) && $docroot !== '') {
            $candidates[] = dirname(rtrim($docroot, '/\\')) . '/goldyab-api-config.php';
        }
        $candidates[] = dirname(__DIR__, 3) . '/goldyab-api-config.php';
        $candidates[] = dirname(__DIR__, 2) . '/goldyab-api-config.php';
        foreach ($candidates as $candidate) {
            if (is_file($candidate)) { $path = $candidate; break; }
        }
    }
    if ($path && is_file($path)) {
        try {
            $loaded = require $path;
            if (is_array($loaded)) $config = $loaded;
        } catch (Throwable $error) {
            error_log('goldyab config error: ' . $error->getMessage());
        }
    }
    return $config;
}

function goldyab_setting(string $key, string $envName, ?string $default = null): ?string {
    $value = goldyab_env($envName);
    if ($value !== null) return $value;
    $config = goldyab_config();
    if (!array_key_exists($key, $config)) return $default;
    $raw = $config[$key];
    if ($raw === null) return $default;
    if (is_array($raw)) $raw = implode(',', array_map('strval', $raw));
    $raw = trim((string) $raw);
    return $raw === '' ? $default : $raw;
}

function goldyab_allowed_origins(): array {
    $raw = goldyab_setting('allowed_origins', 'GOLDYAB_ALLOWED_ORIGINS', 'https://kevinmehr1980-glitch.github.io');
    return array_values(array_filter(array_map('trim', explode(',', (string) $raw))));
}

function goldyab_cors(): void {
    if (PHP_SAPI === 'cli') return;
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && in_array($origin, goldyab_allowed_origins(), true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
    }
    header('Access-Control-Allow-Methods: GET, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-Ingest-Token, If-None-Match');
    header('Access-Control-Max-Age: 600');
}

function goldyab_db(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;
    $dsn = goldyab_setting('dsn', 'GOLDYAB_DB_DSN');
    if (!$dsn) throw new RuntimeException('db_not_configured');
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];
    $pdo = new PDO($dsn, goldyab_setting('user', 'GOLDYAB_DB_USER'), goldyab_setting('pass', 'GOLDYAB_DB_PASS'), $options);
    $pdo->exec("SET NAMES utf8mb4");
    return $pdo;
}

function goldyab_send_json($data, int $status = 200, int $cacheSeconds = 0): void {
    $body = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($body === false) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"error":"encode_failed"}';
        return;
    }
    http_response_code($status);
    goldyab_cors();
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('X-Goldyab-Api: v1');
    if ($cacheSeconds > 0) {
        header('Cache-Control: public, max-age=' . $cacheSeconds . ', stale-while-revalidate=' . ($cacheSeconds * 5));
        $etag = '"' . hash('sha256', $body) . '"';
        header('ETag: ' . $etag);
        $ifNoneMatch = trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''));
        if ($ifNoneMatch !== '' && ($ifNoneMatch === $etag || $ifNoneMatch === 'W/' . $etag)) {
            http_response_code(304);
            return;
        }
    } else {
        header('Cache-Control: no-store, no-cache, must-revalidate');
    }
    echo $body;
}

function goldyab_error(int $status, string $code): void {
    goldyab_send_json(['error' => $code], $status, 0);
}

function goldyab_require_method(string $method = 'GET'): void {
    $actual = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if ($actual === 'OPTIONS') {
        http_response_code(204);
        goldyab_cors();
        exit;
    }
    if ($actual !== $method) {
        header('Allow: ' . $method);
        goldyab_error(405, 'method_not_allowed');
        exit;
    }
}

function goldyab_is_cli(): bool {
    return PHP_SAPI === 'cli';
}

// برای اسکریپت‌های مدیریتی: فقط CLI یا توکن محیطی معتبر
function goldyab_require_admin(): void {
    if (goldyab_is_cli()) return;
    $expected = goldyab_setting('ingest_token', 'GOLDYAB_INGEST_TOKEN');
    $given = (string) ($_SERVER['HTTP_X_INGEST_TOKEN'] ?? '');
    if (!$expected || $given === '' || !hash_equals($expected, $given)) {
        goldyab_error(403, 'forbidden');
        exit;
    }
}
