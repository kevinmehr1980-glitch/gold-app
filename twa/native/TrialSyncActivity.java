package com.kevinmehr.goldyab;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;

/** ثبت زمان پایان مهلت نسخه آزمایشی برای توقف هشدارهای پس‌زمینه پس از ۳ روز. */
public class TrialSyncActivity extends Activity {
    static final String PREFS = "goldyab.trial.native";
    static final String EXPIRES = "expires";
    private static final long MIN_VALID = 1577836800000L; // 2020-01-01
    private static final long MAX_VALID = 4102444800000L; // 2100-01-01

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static long expiresAt(Context context) {
        return prefs(context).getLong(EXPIRES, 0L);
    }

    static boolean isExpired(Context context) {
        long expires = expiresAt(context);
        return expires > 0L && System.currentTimeMillis() >= expires;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            String raw = getIntent() == null || getIntent().getData() == null
                    ? null : getIntent().getData().getQueryParameter("expires");
            long value = raw == null ? 0L : Long.parseLong(raw);
            if (value >= MIN_VALID && value <= MAX_VALID) {
                prefs(this).edit().putLong(EXPIRES, value).apply();
            }
        } catch (Exception ignored) {
            // ورودی نامعتبر نادیده گرفته می‌شود
        }
        finish();
    }
}
