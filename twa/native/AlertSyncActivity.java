package com.kevinmehr.goldyab;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.Iterator;

/** دریافت آستانه‌های وب‌اپ و فعال‌سازی بررسی native در پس‌زمینه. */
public class AlertSyncActivity extends Activity {
    static final String PREFS = "goldyab.background.alerts";
    static final String CONFIG = "config";
    static final String FIRED = "fired";
    private static final int NOTIFICATION_PERMISSION_REQUEST = 91;
    private static final long PERIOD_MS = 15 * 60 * 1000;
    private boolean hasAlerts;

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static JSONObject config(Context context) throws JSONException {
        String value = prefs(context).getString(CONFIG, "");
        return value.isEmpty() ? null : new JSONObject(value);
    }

    static boolean hasAlerts(Context context) {
        try {
            return hasLimits(config(context));
        } catch (JSONException error) {
            return false;
        }
    }

    private static boolean hasLimits(JSONObject config) {
        if (config == null) return false;
        for (String item : new String[]{"gold", "coin"}) {
            JSONObject values = config.optJSONObject(item);
            if (values == null) continue;
            for (String dir : new String[]{"hi", "lo"}) {
                if (!values.isNull(dir) && values.optDouble(dir, Double.NaN) > 0) return true;
            }
        }
        return false;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            String encoded = getIntent() == null || getIntent().getData() == null ? null : getIntent().getData().getQueryParameter("data");
            if (encoded == null || encoded.length() > 4096) throw new JSONException("missing data");
            String json = new String(Base64.decode(encoded, Base64.DEFAULT), StandardCharsets.UTF_8);
            JSONObject next = normalize(new JSONObject(json));
            syncFiredState(next);
            prefs(this).edit().putString(CONFIG, next.toString()).apply();
            hasAlerts = hasLimits(next);
            if (hasAlerts) schedule(this); else cancel(this);
            Toast.makeText(this, hasAlerts ? "هشدارها ذخیره شد. در پس‌زمینه هم بررسی می‌شوند." : "همه هشدارهای پس‌زمینه خاموش شدند.", Toast.LENGTH_LONG).show();
        } catch (IllegalArgumentException | JSONException error) {
            hasAlerts = false;
            Toast.makeText(this, "فرستادن هشدارها به بخش پس‌زمینه نشد.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && hasAlerts
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION_PERMISSION_REQUEST);
        } else if (!notificationsEnabled()) {
            Toast.makeText(this, "برای گرفتن هشدار، اعلان‌های طلایاب را در تنظیمات گوشی روشن کنید.", Toast.LENGTH_LONG).show();
            finish();
        } else {
            finish();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == NOTIFICATION_PERMISSION_REQUEST
                && (results.length == 0 || results[0] != PackageManager.PERMISSION_GRANTED)) {
            Toast.makeText(this, "تا اجازه اعلان ندهید، هشدار در پس‌زمینه نشان داده نمی‌شود.", Toast.LENGTH_LONG).show();
        }
        finish();
    }

    private boolean notificationsEnabled() {
        return Build.VERSION.SDK_INT < 24 || getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    /** فقط دو نرخ پشتیبانی‌شده، آستانه‌های معتبر و وضعیت عبور منتقل می‌شوند. */
    private static JSONObject normalize(JSONObject input) throws JSONException {
        if (input.optInt("version", 0) != 1) throw new JSONException("unsupported version");
        for (String item : new String[]{"gold", "coin"}) {
            JSONObject values = input.optJSONObject(item);
            if (values == null) throw new JSONException("missing item");
            for (String dir : new String[]{"hi", "lo"}) {
                Object value = values.opt(dir);
                if (value == null || value == JSONObject.NULL) {
                    values.put(dir, JSONObject.NULL);
                    continue;
                }
                double limit = values.optDouble(dir, Double.NaN);
                if (!finite(limit) || limit < 1 || limit > 1e12) throw new JSONException("invalid limit");
            }
        }
        if (input.optInt("enabled", 1) != 1) for (String item : new String[]{"gold", "coin"}) {
            JSONObject values = input.getJSONObject(item);
            values.put("hi", JSONObject.NULL).put("lo", JSONObject.NULL);
        }
        JSONObject fired = input.optJSONObject("fired");
        if (fired == null) input.put("fired", new JSONObject());
        else {
            Iterator<String> keys = fired.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                if (!key.matches("^(gold|coin)-(hi|lo)$") || !(fired.opt(key) instanceof Boolean)) keys.remove();
            }
        }
        return input;
    }

    /** اگر آستانه تغییر کند، وضعیت عبور native هم صفر می‌شود تا مجدداً مسلح شود. */
    private void syncFiredState(JSONObject next) {
        try {
            JSONObject previous = config(this);
            JSONObject fired = next.getJSONObject("fired");
            for (String item : new String[]{"gold", "coin"}) {
                for (String dir : new String[]{"hi", "lo"}) {
                    String id = item + "-" + dir;
                    double before = previous == null ? Double.NaN : previous.getJSONObject(item).optDouble(dir, Double.NaN);
                    double after = next.getJSONObject(item).optDouble(dir, Double.NaN);
                    if (!finite(after) || !finite(before) || before != after) fired.remove(id);
                }
            }
        } catch (JSONException ignored) { }
    }

    private static boolean finite(double value) {
        return !Double.isNaN(value) && !Double.isInfinite(value);
    }

    static void schedule(Context context) {
        if (!hasAlerts(context)) { cancel(context); return; }
        JobScheduler scheduler = (JobScheduler) context.getSystemService(JOB_SCHEDULER_SERVICE);
        JobInfo job = new JobInfo.Builder(1830, new ComponentName(context, PriceAlertJobService.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(PERIOD_MS)
                .setBackoffCriteria(5 * 60 * 1000, JobInfo.BACKOFF_POLICY_LINEAR)
                .setPersisted(true)
                .build();
        scheduler.schedule(job);
    }

    static void cancel(Context context) {
        ((JobScheduler) context.getSystemService(JOB_SCHEDULER_SERVICE)).cancel(1830);
    }
}
