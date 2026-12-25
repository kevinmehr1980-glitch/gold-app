<?php
// نرمال‌سازی، اعتبارسنجی و ذخیره دسته‌ای نرخ‌ها؛ هیچ نرخ نامعتبری جایگزین مقدار قبلی نمی‌شود
declare(strict_types=1);

require_once __DIR__ . '/freshness.php';

/**
 * payload را به لیست کاندیدهای معتبر و ردشده‌ها تبدیل می‌کند (بدون DB و قابل تست).
 * پشتیبانی از فرمت canonical {source, defaultAt, rates:{symbol:{value,at,source,unit}}}
 * و فرمت فعلی data/rates.json (gold18, usd:{sell,buy}, emami:{sell,buy}, ...).
 */
function goldyab_normalize_payload($payload, int $nowMs, array $allowedSources): array {
    $result = ['sourceLabel' => 'mixed', 'candidates' => [], 'rejected' => [], 'errors' => []];
    if (!is_array($payload)) {
        $result['errors'][] = 'invalid_payload';
        return $result;
    }
    $defaultSource = isset($payload['source']) && is_string($payload['source']) && trim($payload['source']) !== ''
        ? trim($payload['source']) : 'primary';
    $payloadSource = $defaultSource;
    $result['sourceLabel'] = substr(preg_replace('/[^a-zA-Z0-9_-]/', '', $payloadSource) ?? '', 0, 32) ?: 'mixed';
    $defaultAtRaw = $payload['defaultAt'] ?? $payload['fetchedAt'] ?? $payload['at'] ?? null;
    $defaultAt = goldyab_parse_time_ms($defaultAtRaw);

    $items = [];
    if (isset($payload['rates'])) {
        if (!is_array($payload['rates'])) {
            $result['errors'][] = 'invalid_rates';
            return $result;
        }
        foreach ($payload['rates'] as $symbol => $entry) {
            if (is_array($entry)) {
                $items[] = [
                    'symbol' => (string) $symbol,
                    'value' => $entry['value'] ?? null,
                    'at' => $entry['at'] ?? $defaultAtRaw,
                    'source' => $entry['source'] ?? $defaultSource,
                    'unit' => $entry['unit'] ?? null,
                ];
            } else {
                $items[] = [
                    'symbol' => (string) $symbol,
                    'value' => $entry,
                    'at' => $defaultAtRaw,
                    'source' => $defaultSource,
                    'unit' => null,
                ];
            }
        }
    } else {
        // آداپتور فایل نرخ فعلی اپ
        $single = ['gold18' => 'gold18', 'mithqal' => 'mithqal', 'eur' => 'eur', 'gbp' => 'gbp', 'aed' => 'aed'];
        foreach ($single as $key => $symbol) {
            if (array_key_exists($key, $payload)) {
                $items[] = ['symbol' => $symbol, 'value' => $payload[$key], 'at' => $defaultAtRaw, 'source' => $defaultSource, 'unit' => null];
            }
        }
        if (array_key_exists('usd', $payload)) {
            $usd = $payload['usd'];
            if (is_array($usd)) {
                foreach (['sell' => 'usd', 'buy' => 'usd_buy'] as $field => $symbol) {
                    if (array_key_exists($field, $usd)) {
                        $items[] = ['symbol' => $symbol, 'value' => $usd[$field], 'at' => $defaultAtRaw, 'source' => $defaultSource, 'unit' => null];
                    }
                }
            } else {
                $items[] = ['symbol' => 'usd', 'value' => $usd, 'at' => $defaultAtRaw, 'source' => $defaultSource, 'unit' => null];
            }
        }
        $pairs = ['emami' => 'coin_emami', 'bahar' => 'coin_bahar', 'half' => 'coin_half', 'quarter' => 'coin_quarter', 'gram' => 'coin_gram'];
        foreach ($pairs as $key => $prefix) {
            if (!array_key_exists($key, $payload)) continue;
            $pair = $payload[$key];
            if (is_array($pair)) {
                foreach (['sell' => $prefix, 'buy' => $prefix . '_buy'] as $field => $symbol) {
                    if (array_key_exists($field, $pair)) {
                        $items[] = ['symbol' => $symbol, 'value' => $pair[$field], 'at' => $defaultAtRaw, 'source' => $defaultSource, 'unit' => null];
                    }
                }
            } else {
                $items[] = ['symbol' => $prefix, 'value' => $pair, 'at' => $defaultAtRaw, 'source' => $defaultSource, 'unit' => null];
            }
        }
    }
    if (!$items) $result['errors'][] = 'no_rates_in_payload';

    foreach ($items as $item) {
        $symbol = $item['symbol'];
        $rule = goldyab_asset_rule($symbol);
        if (!$rule) {
            $result['rejected'][] = ['symbol' => $symbol, 'reason' => 'unknown_symbol'];
            continue;
        }
        $value = $item['value'];
        if (!goldyab_valid_number($value, (float) $rule['min'], (float) $rule['max'])) {
            $result['rejected'][] = ['symbol' => $symbol, 'reason' => 'out_of_range'];
            continue;
        }
        $source = is_string($item['source']) ? trim($item['source']) : '';
        if ($source === '' || !in_array($source, $allowedSources, true)) {
            $result['rejected'][] = ['symbol' => $symbol, 'reason' => 'source_not_allowed'];
            continue;
        }
        $at = goldyab_parse_time_ms($item['at']);
        if ($at === null) {
            $result['rejected'][] = ['symbol' => $symbol, 'reason' => 'bad_time'];
            continue;
        }
        if (!goldyab_time_acceptable($at, $nowMs)) {
            $result['rejected'][] = ['symbol' => $symbol, 'reason' => 'stale_or_future_time'];
            continue;
        }
        $unit = $item['unit'] === null || $item['unit'] === '' ? $rule['unit'] : (is_string($item['unit']) ? trim($item['unit']) : '');
        if ($unit !== $rule['unit']) {
            $result['rejected'][] = ['symbol' => $symbol, 'reason' => 'bad_unit'];
            continue;
        }
        $result['candidates'][] = [
            'symbol' => $symbol,
            'value' => (float) $value,
            'at' => $at,
            'source' => $source,
            'unit' => $unit,
        ];
    }
    return $result;
}

/** اعمال کاندیدهای معتبر در DB؛ جمع‌بندی و ثبت ingest_runs را برمی‌گرداند. */
function goldyab_ingest_apply(PDO $db, $payload, int $nowMs, int $historyDays = 30): array {
    $sources = [];
    foreach ($db->query('SELECT code FROM rate_sources WHERE enabled = 1') as $row) $sources[] = (string) $row['code'];
    $normalized = goldyab_normalize_payload($payload, $nowMs, $sources);
    $startedAt = $nowMs;
    $summary = [
        'ok' => false,
        'source' => $normalized['sourceLabel'],
        'accepted' => [],
        'rejected' => $normalized['rejected'],
        'errors' => $normalized['errors'],
    ];

    $run = $db->prepare('INSERT INTO ingest_runs (started_at, source, status, detail) VALUES (?, ?, ?, ?)');
    $run->execute([$startedAt, $summary['source'], 'running', null]);
    $runId = (int) $db->lastInsertId();

    if ($normalized['errors']) {
        $summary['status'] = 'rejected';
        $update = $db->prepare('UPDATE ingest_runs SET finished_at = ?, status = ?, accepted_count = 0, rejected_count = ?, detail = ? WHERE id = ?');
        $update->execute([(int) floor(microtime(true) * 1000), 'rejected', count($normalized['rejected']),
            json_encode($normalized['rejected'], JSON_UNESCAPED_UNICODE), $runId]);
        return $summary;
    }

    $checkAsset = $db->prepare('SELECT symbol FROM assets WHERE symbol = ?');
    $selectRate = $db->prepare('SELECT value, source_time, prev_value, prev_at FROM rates WHERE symbol = ? FOR UPDATE');
    $insertRate = $db->prepare('INSERT INTO rates (symbol, value, unit, source, source_time, fetched_at, prev_value, prev_at) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)');
    $updateRateWithPrev = $db->prepare('UPDATE rates SET value = ?, unit = ?, source = ?, source_time = ?, fetched_at = ?, prev_value = ?, prev_at = ? WHERE symbol = ?');
    $updateRateSame = $db->prepare('UPDATE rates SET source = ?, source_time = ?, fetched_at = ? WHERE symbol = ?');
    $upsertHistory = $db->prepare('INSERT INTO rate_history (symbol, value, source, observed_at, bucket_hour) VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE value = VALUES(value), source = VALUES(source), observed_at = GREATEST(observed_at, VALUES(observed_at))');

    try {
        $db->beginTransaction();
        foreach ($normalized['candidates'] as $item) {
            $symbol = $item['symbol'];
            $checkAsset->execute([$symbol]);
            $assetExists = $checkAsset->fetch();
            $checkAsset->closeCursor();
            if (!$assetExists) {
                $summary['rejected'][] = ['symbol' => $symbol, 'reason' => 'unknown_asset'];
                continue;
            }
            $selectRate->execute([$symbol]);
            $existing = $selectRate->fetch();
            $selectRate->closeCursor();
            $at = (int) $item['at'];
            if ($existing && $at < (int) $existing['source_time']) {
                $summary['rejected'][] = ['symbol' => $symbol, 'reason' => 'older_than_current'];
                continue;
            }
            if (!$existing) {
                $insertRate->execute([$symbol, $item['value'], $item['unit'], $item['source'], $at, $nowMs]);
            } else {
                $oldValue = (float) $existing['value'];
                if (abs($oldValue - $item['value']) < 0.00005) {
                    $updateRateSame->execute([$item['source'], max((int) $existing['source_time'], $at), $nowMs, $symbol]);
                } else {
                    $updateRateWithPrev->execute([$item['value'], $item['unit'], $item['source'], $at, $nowMs,
                        $oldValue, (int) $existing['source_time'], $symbol]);
                }
            }
            $bucket = (int) (floor($at / 3600000) * 3600000);
            $upsertHistory->execute([$symbol, $item['value'], $item['source'], $at, $bucket]);
            $summary['accepted'][] = ['symbol' => $symbol, 'value' => $item['value'], 'source' => $item['source'], 'at' => $at];
        }
        if ($historyDays > 0) {
            $cutoff = $nowMs - $historyDays * 86400000;
            $prune = $db->prepare('DELETE FROM rate_history WHERE observed_at < ?');
            $prune->execute([$cutoff]);
        }
        $acceptedCount = count($summary['accepted']);
        $rejectedCount = count($summary['rejected']);
        $status = $acceptedCount > 0 ? ($rejectedCount > 0 ? 'partial' : 'ok') : 'rejected';
        $detail = $summary['rejected'] ? json_encode($summary['rejected'], JSON_UNESCAPED_UNICODE) : null;
        $finish = $db->prepare('UPDATE ingest_runs SET finished_at = ?, status = ?, accepted_count = ?, rejected_count = ?, detail = ? WHERE id = ?');
        $finish->execute([(int) floor(microtime(true) * 1000), $status, $acceptedCount, $rejectedCount, $detail, $runId]);
        $db->commit();
        $summary['ok'] = $acceptedCount > 0 && $rejectedCount === 0;
        $summary['status'] = $status;
    } catch (Throwable $error) {
        if ($db->inTransaction()) $db->rollBack();
        $fail = $db->prepare('UPDATE ingest_runs SET finished_at = ?, status = ?, detail = ? WHERE id = ?');
        $fail->execute([(int) floor(microtime(true) * 1000), 'error', 'internal_error', $runId]);
        $summary['status'] = 'error';
        $summary['errors'][] = 'db_error';
        error_log('goldyab ingest db error: ' . $error->getMessage());
    }
    return $summary;
}
