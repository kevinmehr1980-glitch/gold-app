<?php
// اجرای schema.sql روی MariaDB — فقط CLI
declare(strict_types=1);

require_once __DIR__ . '/lib/bootstrap.php';

if (!goldyab_is_cli()) {
    goldyab_error(403, 'forbidden');
    exit;
}

try {
    $db = goldyab_db();
    $sql = file_get_contents(__DIR__ . '/schema.sql');
    if ($sql === false) throw new RuntimeException('schema_missing');
    $statements = preg_split('/;\s*(?:\r?\n|$)/', $sql);
    $count = 0;
    foreach ($statements as $statement) {
        $statement = trim($statement);
        if ($statement === '') continue;
        $db->exec($statement);
        $count++;
    }
    echo json_encode(['ok' => true, 'statements' => $count], JSON_UNESCAPED_UNICODE) . "\n";
} catch (Throwable $error) {
    error_log('goldyab migrate error: ' . $error->getMessage());
    fwrite(STDERR, "migrate failed\n");
    exit(1);
}
