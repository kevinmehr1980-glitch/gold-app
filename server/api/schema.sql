-- طرح پایگاه‌داده API نرخ طلایاب (MariaDB 10.4+ / InnoDB / utf8mb4)
-- اجرا با: php server/api/migrate.php
-- این فایل idempotent است و داده‌های اولیه را با INSERT IGNORE اضافه می‌کند.

CREATE TABLE IF NOT EXISTS rate_sources (
  code VARCHAR(32) NOT NULL,
  title VARCHAR(100) NOT NULL,
  priority TINYINT UNSIGNED NOT NULL DEFAULT 100,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS assets (
  symbol VARCHAR(32) NOT NULL,
  title VARCHAR(100) NOT NULL,
  unit VARCHAR(16) NOT NULL DEFAULT 'toman',
  min_value DECIMAL(24,4) NOT NULL,
  max_value DECIMAL(24,4) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 100,
  alertable TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (symbol)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rates (
  symbol VARCHAR(32) NOT NULL,
  value DECIMAL(24,4) NOT NULL,
  unit VARCHAR(16) NOT NULL DEFAULT 'toman',
  source VARCHAR(32) NOT NULL,
  source_time BIGINT NOT NULL,
  fetched_at BIGINT NOT NULL,
  prev_value DECIMAL(24,4) NULL,
  prev_at BIGINT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (symbol),
  KEY idx_rates_source (source),
  KEY idx_rates_source_time (source_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  symbol VARCHAR(32) NOT NULL,
  value DECIMAL(24,4) NOT NULL,
  source VARCHAR(32) NOT NULL,
  observed_at BIGINT NOT NULL,
  bucket_hour BIGINT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_history_symbol_hour (symbol, bucket_hour),
  KEY idx_history_symbol_time (symbol, observed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ingest_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  started_at BIGINT NOT NULL,
  finished_at BIGINT NULL,
  source VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL,
  accepted_count INT UNSIGNED NOT NULL DEFAULT 0,
  rejected_count INT UNSIGNED NOT NULL DEFAULT 0,
  detail TEXT NULL,
  PRIMARY KEY (id),
  KEY idx_ingest_started (started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS market_holidays (
  holiday_date DATE NOT NULL,
  reason VARCHAR(200) NOT NULL,
  PRIMARY KEY (holiday_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS market_status (
  id TINYINT UNSIGNED NOT NULL,
  manually_closed TINYINT(1) NOT NULL DEFAULT 0,
  reason VARCHAR(200) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS api_rate_limits (
  bucket_key CHAR(64) NOT NULL,
  window_start BIGINT NOT NULL,
  hits INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_key, window_start),
  KEY idx_rate_window (window_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO rate_sources (code, title, priority, enabled) VALUES
  ('primary', 'منبع اصلی', 10, 1),
  ('backup-a', 'پشتیبان الف', 20, 1),
  ('backup-b', 'پشتیبان ب', 30, 1);

INSERT IGNORE INTO assets (symbol, title, unit, min_value, max_value, sort_order, alertable) VALUES
  ('gold18', 'طلای ۱۸ عیار', 'toman', 1000000, 1000000000, 10, 1),
  ('mithqal', 'مظنه', 'toman', 1000000, 10000000000, 20, 0),
  ('usd', 'دلار', 'toman', 100000, 10000000, 30, 0),
  ('usd_buy', 'خرید دلار', 'toman', 100000, 10000000, 31, 0),
  ('eur', 'یورو', 'toman', 100000, 10000000, 40, 0),
  ('gbp', 'پوند', 'toman', 100000, 10000000, 50, 0),
  ('aed', 'درهم', 'toman', 10000, 10000000, 60, 0),
  ('coin_emami', 'سکه امامی', 'toman', 1000000, 100000000000, 70, 1),
  ('coin_emami_buy', 'خرید سکه امامی', 'toman', 1000000, 100000000000, 71, 0),
  ('coin_bahar', 'سکه بهار آزادی', 'toman', 1000000, 100000000000, 80, 0),
  ('coin_bahar_buy', 'خرید سکه بهار آزادی', 'toman', 1000000, 100000000000, 81, 0),
  ('coin_half', 'نیم سکه', 'toman', 1000000, 100000000000, 90, 0),
  ('coin_half_buy', 'خرید نیم سکه', 'toman', 1000000, 100000000000, 91, 0),
  ('coin_quarter', 'ربع سکه', 'toman', 1000000, 100000000000, 100, 0),
  ('coin_quarter_buy', 'خرید ربع سکه', 'toman', 1000000, 100000000000, 101, 0),
  ('coin_gram', 'سکه گرمی', 'toman', 1000000, 100000000000, 110, 0),
  ('coin_gram_buy', 'خرید سکه گرمی', 'toman', 1000000, 100000000000, 111, 0);

INSERT IGNORE INTO market_status (id, manually_closed, reason) VALUES (1, 0, NULL);
