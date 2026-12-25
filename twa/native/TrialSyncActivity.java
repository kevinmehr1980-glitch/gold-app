package com.kevinmehr.goldyab;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;

/** ثبت زمان پایان مهلت نسخه آزمایشی برای توقف هشدارهای پس‌زمینه پس از ۳ روز. */
public class TrialSyncActivity extends Activity {
    static final String PREFS = "goldyab.trial.native";
    static final String EXPIRES = "expires";
    static final String LOCKED = "locked";
    private static final long MIN_VALID = 1577836800000L; // 2020-01-01
    private static final long MAX_VALID = 4102444800000L; // 2100-01-01

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static long expiresAt(Context context) {
        return prefs(context).getLong(EXPIRES, 0L);
    }

    static boolean isExpired(Context context) {
        if (prefs(context).getBoolean(LOCKED, false)) return true;
        long expires = expiresAt(context);
        return expires > 0L && System.currentTimeMillis() >= expires;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            if (getIntent() != null && getIntent().getData() != null) {
                String raw = getIntent().getData().getQueryParameter("expires");
                if (raw != null) {
                    long value = Long.parseLong(raw);
                    if (value >= MIN_VALID && value <= MAX_VALID) {
                        prefs(this).edit().putLong(EXPIRES, value).apply();
                    }
                }
                String locked = getIntent().getData().getQueryParameter("locked");
                if ("1".equals(locked) || "true".equals(locked)) {
                    prefs(this).edit().putBoolean(LOCKED, true).apply();
                } else if ("0".equals(locked) || "false".equals(locked)) {
                    prefs(this).edit().putBoolean(LOCKED, false).apply();
                }
            }
        } catch (Exception ignored) {
            // ورودی نامعتبر نادیده گرفته می‌شود
        }
        finish();
    }
}
