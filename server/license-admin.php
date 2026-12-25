<?php
// مدیریت اشتراک/مجوز فقط از CLI (فاز ۵): create | list | show | renew | revoke | transfer
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/license-lib.php';

function goldyab_admin_fail(string $message): void {
    fwrite(STDERR, $message . "\n");
    exit(1);
}

$args = array_slice($argv, 1);
$command = $args[0] ?? '';
$positional = [];
$options = [];
foreach (array_slice($args, 1) as $arg) {
    if (str_starts_with($arg, '--')) {
        $pair = explode('=', substr($arg, 2), 2);
        $options[$pair[0]] = $pair[1] ?? '1';
    } else {
        $positional[] = $arg;
    }
}

try {
    $config = goldyab_license_config();
    $db = goldyab_license_db($config);
    $now = (int) (microtime(true) * 1000);

    if ($command === 'create') {
        $days = goldyab_license_parse_days($options['days'] ?? '30');
        if ($days === null) goldyab_admin_fail('days must be 1..3650');
        $id = bin2hex(random_bytes(12));
        $code = goldyab_license_generate_code();
        $hash = goldyab_license_code_hash($code);
        $db->prepare('INSERT INTO licenses (id, code_hash, plan, duration_days, expires_at, device_key, revoked_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, NULL, NULL, NULL, ?, ?)')->execute([$id, $hash, 'full', $days, $now, $now]);
        goldyab_license_log_event($db, $id, 'create', $now, 'days=' . $days);
        echo "license_id=$id\n";
        echo "activation_code=$code\n";
        echo "days=$days\n";
        echo "note=activation_code is shown once and stored hashed; keep it private\n";
        exit(0);
    }

    if ($command === 'list') {
        $rows = $db->query('SELECT * FROM licenses ORDER BY created_at DESC')->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as $row) {
            $revoked = $row['revoked_at'] === null ? null : (int) $row['revoked_at'];
            $expires = $row['expires_at'] === null ? null : (int) $row['expires_at'];
            echo $row['id']
                . ' status=' . goldyab_license_state($expires, $revoked, $now)
                . ' days=' . $row['duration_days']
                . ' expires_at=' . ($expires === null ? 'pending' : (string) $expires)
                . ' device=' . ($row['device_key'] === null ? 'unbound' : 'bound')
                . ' renew_code_valid=' . ($revoked === null ? 'yes' : 'no')
                . "\n";
        }
        exit(0);
    }

    $id = $positional[0] ?? '';
    if ($id === '' || !preg_match('/^[0-9a-f]{16,64}$/D', $id)) goldyab_admin_fail('license id required');
    $stmt = $db->prepare('SELECT * FROM licenses WHERE id = ?');
    $stmt->execute([$id]);
    $license = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$license) goldyab_admin_fail('license not found');

    if ($command === 'show') {
        $events = $db->prepare('SELECT action, at, detail FROM license_events WHERE license_id = ? ORDER BY id ASC');
        $events->execute([$id]);
        echo json_encode([
            'id' => $license['id'],
            'plan' => $license['plan'],
            'duration_days' => (int) $license['duration_days'],
            'expires_at' => $license['expires_at'] === null ? null : (int) $license['expires_at'],
            'revoked_at' => $license['revoked_at'] === null ? null : (int) $license['revoked_at'],
            'device_bound' => $license['device_key'] !== null,
            'transfer_pending' => $license['transfer_hash'] !== null,
            'events' => $events->fetchAll(PDO::FETCH_ASSOC),
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n";
        exit(0);
    }

    if ($command === 'renew') {
        if ($license['revoked_at'] !== null) goldyab_admin_fail('license is revoked');
        $days = goldyab_license_parse_days($options['days'] ?? '');
        if ($days === null) goldyab_admin_fail('days must be 1..3650');
        if ($license['expires_at'] === null) {
            $duration = (int) $license['duration_days'] + $days;
            $db->prepare('UPDATE licenses SET duration_days = ?, updated_at = ? WHERE id = ?')
                ->execute([$duration, $now, $id]);
            goldyab_license_log_event($db, $id, 'renew', $now, 'unactivated_days=' . $days);
            echo "license_id=$id\nduration_days=$duration\nexpires_at=pending\n";
        } else {
            $base = max($now, (int) $license['expires_at']);
            $expires = $base + $days * GOLDYAB_LICENSE_DAY_MS;
            $db->prepare('UPDATE licenses SET expires_at = ?, updated_at = ? WHERE id = ?')
                ->execute([$expires, $now, $id]);
            goldyab_license_log_event($db, $id, 'renew', $now, 'days=' . $days);
            echo "license_id=$id\nexpires_at=$expires\n";
        }
        exit(0);
    }

    if ($command === 'revoke') {
        if ($license['revoked_at'] === null) {
            $db->prepare('UPDATE licenses SET revoked_at = ?, transfer_hash = NULL, transfer_expires_at = NULL, updated_at = ? WHERE id = ?')
                ->execute([$now, $now, $id]);
            goldyab_license_log_event($db, $id, 'revoke', $now);
        }
        echo "license_id=$id\nstatus=revoked\n";
        exit(0);
    }

    if ($command === 'transfer') {
        if ($license['revoked_at'] !== null) goldyab_admin_fail('license is revoked');
        $expires = goldyab_license_transfer_expiry($now, $options['hours'] ?? '24');
        if ($expires === null) goldyab_admin_fail('hours must be 1..168');
        $token = goldyab_license_generate_transfer_token();
        $db->prepare('UPDATE licenses SET transfer_hash = ?, transfer_expires_at = ?, updated_at = ? WHERE id = ?')
            ->execute([hash('sha256', $token), $expires, $now, $id]);
        goldyab_license_log_event($db, $id, 'transfer_issued', $now, 'hours=' . ($options['hours'] ?? '24'));
        echo "license_id=$id\n";
        echo "transfer_token=$token\n";
        echo "expires_at=$expires\n";
        echo "note=one-time transfer token; enter it with the activation code on the new device\n";
        exit(0);
    }

    goldyab_admin_fail('usage: license-admin.php create --days=N | list | show <id> | renew <id> --days=N | revoke <id> | transfer <id> [--hours=24]');
} catch (Throwable $error) {
    fwrite(STDERR, 'license admin error: ' . $error->getMessage() . "\n");
    exit(1);
}
