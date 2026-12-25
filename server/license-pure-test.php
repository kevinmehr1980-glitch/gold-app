<?php
// تست‌های خالص کتابخانه مجوز فاز ۵ — اجرا: php server/license-pure-test.php
declare(strict_types=1);
require __DIR__ . '/license-lib.php';

$pass = 0;
$fail = 0;
function check(string $name, bool $cond, string $detail = ''): void {
    global $pass, $fail;
    if ($cond) $pass++; else $fail++;
    echo ($cond ? 'PASS' : 'FAIL') . ' | ' . $name . (!$cond && $detail !== '' ? ' | ' . $detail : '') . "\n";
}

$formatted = 'GL-1A2B3C-4D5E6F-7A8B9C-0D1E2F';
$canonical = goldyab_license_normalize_code(strtolower($formatted));
check('normalize activation code strips dashes/case', $canonical === 'GL1A2B3C4D5E6F7A8B9C0D1E2F');
check('bad activation code rejected', goldyab_license_normalize_code('GL-123') === null && goldyab_license_normalize_code('AB-1A2B3C4D5E6F7A8B9C0D1E2F') === null);
check('format activation code groups', goldyab_license_format_code($canonical) === $formatted);
$generated = goldyab_license_generate_code();
check('generated activation code has valid format', goldyab_license_normalize_code($generated) !== null && goldyab_license_format_code(goldyab_license_normalize_code($generated)) === $generated);
check('generated activation codes differ', goldyab_license_generate_code() !== goldyab_license_generate_code());
check('code hash matches canonical normalization', goldyab_license_code_hash($generated) === hash('sha256', goldyab_license_normalize_code($generated)));
check('invalid code hash is null', goldyab_license_code_hash('bad') === null);

check('device id normalization', goldyab_license_normalize_did(' ABCDEF12 ') === 'abcdef12' && goldyab_license_normalize_did('xyz') === null && goldyab_license_normalize_did(str_repeat('a', 65)) === null);
check('device key is sha256', goldyab_license_device_key('abcdef12') === hash('sha256', 'abcdef12'));
$token = goldyab_license_generate_transfer_token();
check('transfer token normalize', goldyab_license_normalize_transfer_token(' ' . strtoupper($token) . ' ') === $token && goldyab_license_normalize_transfer_token('abc') === null);

$now = 1800000000000;
check('license state boundaries', goldyab_license_state(null, null, $now) === 'pending'
    && goldyab_license_state($now + 1, null, $now) === 'active'
    && goldyab_license_state($now, null, $now) === 'expired'
    && goldyab_license_state($now + 1000, $now - 1, $now) === 'revoked');
check('parse days bounds', goldyab_license_parse_days('30') === 30 && goldyab_license_parse_days('0') === null
    && goldyab_license_parse_days('3651') === null && goldyab_license_parse_days('abc') === null && goldyab_license_parse_days(5) === 5);
check('transfer expiry bounds', goldyab_license_transfer_expiry($now, '24') === $now + 24 * 3600 * 1000
    && goldyab_license_transfer_expiry($now, '0') === null && goldyab_license_transfer_expiry($now, '169') === null);

$sub = hash('sha256', 'abcdef12');
$claims = goldyab_license_build_claims('full', 'lic-1234', $sub, $now + 30 * GOLDYAB_LICENSE_DAY_MS, 259200, $now);
check('claims include signed fields', $claims['v'] === 1 && $claims['typ'] === 'goldyab-license' && $claims['plan'] === 'full'
    && $claims['lid'] === 'lic-1234' && $claims['sub'] === $sub && $claims['iat'] === $now
    && $claims['exp'] === $now + 30 * GOLDYAB_LICENSE_DAY_MS && $claims['graceMs'] === 259200000);
$badClaimRejected = false;
try { goldyab_license_build_claims('full', 'x', $sub, $now, 1, $now); } catch (InvalidArgumentException $e) { $badClaimRejected = true; }
check('invalid claims rejected', $badClaimRejected);

$key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
if ($key === false) {
    check('RSA test key generation', false, 'openssl_pkey_new failed');
} else {
    $details = openssl_pkey_get_details($key);
    $publicPem = $details['key'] ?? '';
    $signed = goldyab_license_sign_token($claims, $key);
    $parts = explode('.', $signed);
    check('signed token has gl1.payload.signature format', count($parts) === 3 && $parts[0] === 'gl1' && strlen($parts[1]) > 10 && strlen($parts[2]) > 10);
    $segment = $parts[0] . '.' . $parts[1];
    $rawSig = base64_decode(strtr($parts[2], '-_', '+/') . str_repeat('=', (4 - strlen($parts[2]) % 4) % 4), true);
    check('token signature verifies with public key', $rawSig !== false && openssl_verify($segment, $rawSig, $publicPem, OPENSSL_ALGO_SHA256) === 1);
    $payloadJson = base64_decode(strtr($parts[1], '-_', '+/') . str_repeat('=', (4 - strlen($parts[1]) % 4) % 4), true);
    $decoded = json_decode((string) $payloadJson, true);
    check('token payload roundtrip', is_array($decoded) && $decoded['typ'] === 'goldyab-license' && $decoded['sub'] === $sub && $decoded['graceMs'] === 259200000);
    $tamperedSegment = $parts[0] . '.' . goldyab_license_base64url(json_encode(array_merge($decoded, ['exp' => $now + 999 * GOLDYAB_LICENSE_DAY_MS])));
    $tamperedSig = openssl_verify($tamperedSegment, $rawSig, $publicPem, OPENSSL_ALGO_SHA256);
    check('tampered payload fails signature check', $tamperedSig !== 1);
}

echo "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
