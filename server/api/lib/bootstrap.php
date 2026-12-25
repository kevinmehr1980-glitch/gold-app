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

function goldyab_security_headers(): void {
    if (PHP_SAPI === 'cli') return;
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: no-referrer');
    header('Permissions-Policy: geolocation=(), microphone=(), camera=()');
    header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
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

// محاسبه خالص تصمیم محدودیت درخواست؛ null یعنی مجاز، عدد یعنی ثانیه تا تلاش بعدی.
function goldyab_rate_retry_after(int $hits, int $limit, int $nowSec, int $windowStart, int $window): ?int {
    if ($limit <= 0 || $hits <= $limit) return null;
    return max(1, $window - max(0, $nowSec - $windowStart));
}

// محدودیت ساده پنجره‌ای بر پایه DB؛ فقط REMOTE_ADDR (هدرهای X-Forwarded-* قابل جعل‌اند).
function goldyab_rate_limit(string $scope, ?int $limit = null, int $window = 60): void {
    if (PHP_SAPI === 'cli') return;
    $configured = goldyab_setting('rate_limit_per_min', 'GOLDYAB_RATE_LIMIT_PER_MIN', '120');
    $max = $limit ?? (is_numeric($configured) ? (int) $configured : 120);
    if ($max <= 0) return;
    $window = max(10, $window);
    $nowSec = (int) floor(microtime(true));
    $windowStart = intdiv($nowSec, $window) * $window;
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $bucket = hash('sha256', $scope . ':' . $ip . ':' . $window);
    $hits = 0;
    try {
        $db = goldyab_db();
        $db->prepare('INSERT INTO api_rate_limits (bucket_key, window_start, hits) VALUES (?, ?, 1)
            ON DUPLICATE KEY UPDATE hits = hits + 1')->execute([$bucket, $windowStart]);
        $query = $db->prepare('SELECT hits FROM api_rate_limits WHERE bucket_key = ? AND window_start = ?');
        $query->execute([$bucket, $windowStart]);
        $hits = (int) $query->fetchColumn();
        if (($hits % 50) === 1) {
            $db->prepare('DELETE FROM api_rate_limits WHERE window_start < ?')->execute([$windowStart - 2 * $window]);
        }
    } catch (Throwable $error) {
        // fail-open: نبود جدول/خطای موقت DB نباید سرویس نرخ را از کار بیندازد.
        error_log('goldyab rate limit error: ' . $error->getMessage());
        return;
    }
    $retry = goldyab_rate_retry_after($hits, $max, $nowSec, $windowStart, $window);
    if ($retry !== null) {
        header('Retry-After: ' . $retry);
        goldyab_error(429, 'rate_limited');
        exit;
    }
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
    goldyab_security_headers();
    header('Content-Type: application/json; charset=utf-8');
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
        goldyab_security_headers();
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
