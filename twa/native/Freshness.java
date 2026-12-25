package com.kevinmehr.goldyab;

/** قواعد مشترک تازگی و اعتبارسنجی — باید با freshness-core.js و server/api/lib/freshness.php یکسان بماند. */
final class Freshness {
    static final long MAX_FUTURE_MS = 10L * 60 * 1000;
    static final long RATES_ACCEPT_MS = 12L * 60 * 60 * 1000;
    static final long ALERT_MAX_AGE_MS = 60L * 60 * 1000;

    static final double GOLD18_MIN = 1e6;
    static final double GOLD18_MAX = 1e9;
    static final double MITHQAL_MIN = 1e6;
    static final double MITHQAL_MAX = 1e10;
    static final double USD_MIN = 1e5;
    static final double USD_MAX = 1e7;
    static final double EUR_MIN = 1e5;
    static final double EUR_MAX = 1e7;
    static final double GBP_MIN = 1e5;
    static final double GBP_MAX = 1e7;
    static final double AED_MIN = 1e4;
    static final double AED_MAX = 1e7;
    static final double COIN_MIN = 1e6;
    static final double COIN_MAX = 1e11;

    static boolean validNumber(double value, double min, double max) {
        return !Double.isNaN(value) && !Double.isInfinite(value) && value >= min && value <= max;
    }

    static boolean isAcceptableTime(long at, long now, long maxAgeMs) {
        if (at <= 0 || now <= 0) return false;
        if (at > now + MAX_FUTURE_MS) return false;
        return now - at <= maxAgeMs;
    }

    static boolean isAcceptableTime(long at, long now) {
        return isAcceptableTime(at, now, RATES_ACCEPT_MS);
    }

    static boolean isAlertFresh(long at, long now) {
        return isAcceptableTime(at, now, ALERT_MAX_AGE_MS);
    }

    private Freshness() {}
}
