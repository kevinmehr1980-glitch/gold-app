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
import java.util.Calendar;
import java.util.Iterator;
import java.util.TimeZone;

/** دریافت آستانه‌های وب‌اپ و فعال‌سازی بررسی native در پس‌زمینه (قیمت، درصد، حباب، سود و ساعات سکوت). */
public class AlertSyncActivity extends Activity {
    static final String PREFS = "goldyab.background.alerts";
    static final String CONFIG = "config";
    static final String FIRED = "fired";
    static final String HISTORY = "history";
    private static final int NOTIFICATION_PERMISSION_REQUEST = 91;
    private static final long PERIOD_MS = 15 * 60 * 1000;
    private static final String[] RULE_IDS = {
            "gold-hi", "gold-lo", "coin-hi", "coin-lo",
            "gold-pct-up", "gold-pct-down", "bubble-hi", "profit-target"
    };
    private static final String TIME_PATTERN = "^([01]\\d|2[0-3]):[0-5]\\d$";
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
        for (String id : RULE_IDS) {
            double limit = limitOf(config, id);
            if (finite(limit) && limit > 0) return true;
        }
        return false;
    }

    static double limitOf(JSONObject config, String id) {
        if (config == null) return Double.NaN;
        try {
            if (id.equals("gold-hi") || id.equals("gold-lo") || id.equals("coin-hi") || id.equals("coin-lo")) {
                int dash = id.indexOf('-');
                JSONObject item = config.optJSONObject(id.substring(0, dash));
                return item == null ? Double.NaN : item.optDouble(id.substring(dash + 1), Double.NaN);
            }
            if (id.equals("gold-pct-up") || id.equals("gold-pct-down")) {
                JSONObject pct = config.optJSONObject("pct");
                return pct == null ? Double.NaN : pct.optDouble(id.substring("gold-pct-".length()), Double.NaN);
            }
            if (id.equals("bubble-hi")) {
                JSONObject bubble = config.optJSONObject("bubble");
                return bubble == null ? Double.NaN : bubble.optDouble("hi", Double.NaN);
            }
            if (id.equals("profit-target")) {
                JSONObject profit = config.optJSONObject("profit");
                return profit == null ? Double.NaN : profit.optDouble("target", Double.NaN);
            }
        } catch (RuntimeException ignored) { }
        return Double.NaN;
    }

    static boolean isQuietNow(JSONObject config, long now) {
        if (config == null) return false;
        JSONObject quiet = config.optJSONObject("quiet");
        if (quiet == null || !quiet.optBoolean("enabled", false)) return false;
        int start = minutes(quiet.optString("start", ""));
        int end = minutes(quiet.optString("end", ""));
        if (start < 0 || end < 0 || start == end) return false;
        Calendar calendar = Calendar.getInstance(TimeZone.getTimeZone("GMT+03:30"));
        calendar.setTimeInMillis(now);
        int mins = calendar.get(Calendar.HOUR_OF_DAY) * 60 + calendar.get(Calendar.MINUTE);
        return start < end ? (mins >= start && mins < end) : (mins >= start || mins < end);
    }

    private static int minutes(String value) {
        if (value == null || !value.matches(TIME_PATTERN)) return -1;
        String[] parts = value.split(":");
        return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            String encoded = getIntent() == null || getIntent().getData() == null ? null : getIntent().getData().getQueryParameter("data");
            if (encoded == null || encoded.length() > 4096) throw new JSONException("missing data");
            // پل وب JSON خام می‌فرستد؛ برای سازگاری، ورودی Base64 قدیمی هم پذیرفته می‌شود.
            String json = encoded.trim().startsWith("{")
                    ? encoded
                    : new String(Base64.decode(encoded, Base64.DEFAULT), StandardCharsets.UTF_8);
            JSONObject next = normalize(new JSONObject(json));
            JSONObject storedFired = mergeFiredState(next);
            prefs(this).edit()
                    .putString(CONFIG, next.toString())
                    .putString(FIRED, storedFired.toString())
                    .apply();
            hasAlerts = hasLimits(next);
            if (hasAlerts) schedule(this); else cancel(this);
            GoldWidgetProvider.updateWidget(this);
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

    /** دو نرخ قیمت، درصد، حباب، سود، ساعات سکوت و خلاصه سبد فعال با اعتبارسنجی سخت‌گیرانه منتقل می‌شوند. */
    private static JSONObject normalize(JSONObject input) throws JSONException {
        int version = input.optInt("version", 0);
        if (version != 1 && version != 2) throw new JSONException("unsupported version");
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
        normalizeLimitObject(input, "pct", new String[]{"up", "down"}, 0.01, 100);
        normalizeLimitObject(input, "bubble", new String[]{"hi"}, 0.1, 1000);
        normalizeLimitObject(input, "profit", new String[]{"target"}, 1, 1e15);

        JSONObject quiet = input.optJSONObject("quiet");
        if (quiet == null) {
            if (input.has("quiet") && !input.isNull("quiet")) throw new JSONException("invalid quiet");
            quiet = new JSONObject();
            input.put("quiet", quiet);
        }
        if (!quiet.has("enabled")) quiet.put("enabled", false);
        if (!(quiet.opt("enabled") instanceof Boolean)) throw new JSONException("invalid quiet enabled");
        if (!quiet.has("start")) quiet.put("start", "23:00");
        if (!quiet.has("end")) quiet.put("end", "07:00");
        if (!quiet.optString("start", "").matches(TIME_PATTERN)
                || !quiet.optString("end", "").matches(TIME_PATTERN)) throw new JSONException("invalid quiet time");

        Object portfolioValue = input.opt("portfolio");
        if (portfolioValue != null && portfolioValue != JSONObject.NULL) {
            JSONObject portfolio = input.optJSONObject("portfolio");
            if (portfolio == null) throw new JSONException("invalid portfolio");
            validateOptionalNumber(portfolio, "weight", 0, 1e9);
            validateOptionalNumber(portfolio, "cost", 0, 1e18);
            validateOptionalNumber(portfolio, "realizedProfit", -1e18, 1e18);
        } else {
            input.remove("portfolio");
        }
        input.remove("lastFired");

        if (input.optInt("enabled", 1) != 1) {
            for (String item : new String[]{"gold", "coin"}) {
                JSONObject values = input.getJSONObject(item);
                values.put("hi", JSONObject.NULL).put("lo", JSONObject.NULL);
            }
            input.getJSONObject("pct").put("up", JSONObject.NULL).put("down", JSONObject.NULL);
            input.getJSONObject("bubble").put("hi", JSONObject.NULL);
            input.getJSONObject("profit").put("target", JSONObject.NULL);
        }
        JSONObject fired = input.optJSONObject("fired");
        if (fired == null) input.put("fired", new JSONObject());
        else {
            Iterator<String> keys = fired.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                if (!isRuleId(key) || !(fired.opt(key) instanceof Boolean)) keys.remove();
            }
        }
        return input;
    }

    private static void normalizeLimitObject(JSONObject root, String name, String[] keys, double min, double max)
            throws JSONException {
        JSONObject obj = root.optJSONObject(name);
        if (obj == null) {
            if (root.has(name) && !root.isNull(name)) throw new JSONException("invalid " + name);
            obj = new JSONObject();
            root.put(name, obj);
        }
        for (String key : keys) {
            Object value = obj.opt(key);
            if (value == null || value == JSONObject.NULL) {
                obj.put(key, JSONObject.NULL);
                continue;
            }
            double limit = obj.optDouble(key, Double.NaN);
            if (!finite(limit) || limit < min || limit > max) throw new JSONException("invalid limit");
        }
    }

    private static void validateOptionalNumber(JSONObject obj, String key, double min, double max)
            throws JSONException {
        Object value = obj.opt(key);
        if (value == null || value == JSONObject.NULL) {
            obj.put(key, 0);
            return;
        }
        double number = obj.optDouble(key, Double.NaN);
        if (!finite(number) || number < min || number > max) throw new JSONException("invalid portfolio");
    }

    private static boolean isRuleId(String key) {
        for (String id : RULE_IDS) if (id.equals(key)) return true;
        return false;
    }

    /** اگر آستانه تغییر کند، وضعیت عبور native هم صفر می‌شود تا مجدداً مسلح شود؛ بقیه وضعیت‌ها حفظ می‌شوند. */
    private JSONObject mergeFiredState(JSONObject next) {
        JSONObject fired = next.optJSONObject("fired");
        if (fired == null) fired = new JSONObject();
        JSONObject stored;
        try {
            stored = new JSONObject(prefs(this).getString(FIRED, "{}"));
        } catch (Exception error) {
            stored = new JSONObject();
        }
        JSONObject previous = null;
        try { previous = config(this); } catch (JSONException ignored) { }
        for (String id : RULE_IDS) {
            double before = limitOf(previous, id);
            double after = limitOf(next, id);
            if (!finite(after) || !finite(before) || before != after) {
                fired.remove(id);
                stored.remove(id);
            } else if (fired.optBoolean(id, false)) {
                try { stored.put(id, true); } catch (JSONException ignored) { }
            }
        }
        try { next.put("fired", stored); } catch (JSONException ignored) { }
        return stored;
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
