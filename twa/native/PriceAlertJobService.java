package com.kevinmehr.goldyab;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.GregorianCalendar;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** بررسی نرخ با JobScheduler حتی پس از بسته‌شدن رابط وب برنامه. */
public class PriceAlertJobService extends JobService {
    private static final String POP_URL = "https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/popular.json";
    private static final String PRICETO_URL = "https://api.priceto.day/v1/latest/irr/";
    private static final String CHANNEL_ID = "price_alerts";
    private static final long YEARS_2020 = 1577836800000L;
    private ExecutorService executor;
    private volatile boolean stopped;
    private JobParameters activeJob;

    @Override
    public boolean onStartJob(JobParameters params) {
        stopped = false;
        activeJob = params;
        executor = Executors.newSingleThreadExecutor();
        executor.execute(() -> {
            boolean retry = runAlerts();
            new Handler(Looper.getMainLooper()).post(() -> {
                if (activeJob == params) {
                    activeJob = null;
                    jobFinished(params, retry && !stopped);
                }
            });
        });
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        stopped = true;
        if (activeJob == params) activeJob = null;
        if (executor != null) executor.shutdownNow();
        return true;
    }

    /** @return true اگر دریافت شبکه ناموفق بوده و تلاش مجدد لازم است. */
    private boolean runAlerts() {
        try {
            if (TrialSyncActivity.isExpired(this)) return false;
            if (!AlertSyncActivity.hasAlerts(this)) return false;
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) return false;
            NotificationManager notifications = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 24 && !notifications.areNotificationsEnabled()) return false;
            Prices prices = fetchPrices();
            if (prices == null) return true;
            JSONObject config = AlertSyncActivity.config(this);
            if (config == null || stopped) return false;
            SharedPreferences preferences = AlertSyncActivity.prefs(this);
            JSONObject fired;
            try {
                fired = new JSONObject(preferences.getString(AlertSyncActivity.FIRED, "{}"));
            } catch (Exception error) {
                fired = new JSONObject();
            }
            boolean changed = false;
            for (String item : new String[]{"gold", "coin"}) {
                Double price = item.equals("gold") ? prices.gold : prices.coin;
                if (price == null || !(price > 0)) continue;
                JSONObject limits = config.getJSONObject(item);
                for (String dir : new String[]{"hi", "lo"}) {
                    String id = item + "-" + dir;
                    double limit = limits.optDouble(dir, Double.NaN);
                    if (!finite(limit) || limit < 1) {
                        if (fired.has(id)) { fired.remove(id); changed = true; }
                        continue;
                    }
                    boolean hit = dir.equals("hi") ? price >= limit : price <= limit;
                    if (hit) {
                        if (!fired.optBoolean(id, false)) {
                            sendNotification(id, item, dir, price, limit);
                            fired.put(id, true);
                            changed = true;
                        }
                    } else if (fired.has(id)) {
                        fired.remove(id);
                        changed = true;
                    }
                }
            }
            if (changed) preferences.edit().putString(AlertSyncActivity.FIRED, fired.toString()).apply();
            return false;
        } catch (Exception error) {
            return true;
        }
    }

    private void sendNotification(String id, String item, String direction, double price, double limit) {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "هشدار قیمت", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("وقتی قیمت طلا یا سکه از آستانه‌ای که تعیین کرده‌اید رد شود");
            manager.createNotificationChannel(channel);
        }
        if (Build.VERSION.SDK_INT >= 24 && !manager.areNotificationsEnabled()) return;

        String page = TrialSyncActivity.expiresAt(this) > 0L ? "trial.html" : "index.html";
        Intent launch = new Intent(Intent.ACTION_VIEW, Uri.parse("https://kevinmehr1980-glitch.github.io/gold-app/" + page + "?app=android"));
        launch.setClassName(getPackageName(), "com.kevinmehr.goldyab.LauncherActivity");
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent content = PendingIntent.getActivity(this, 0, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String title = (item.equals("gold") ? "گرم ۱۸ عیار" : "سکه امامی") + " · هشدار طلایاب";
        String body = (direction.equals("hi") ? "به بالاتر از " : "به پایین‌تر از ") + money(limit)
                + " تومان رسید. قیمت فعلی: " + money(price) + " تومان";
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL_ID) : new Notification.Builder(this);
        Notification notification = builder.setSmallIcon(getApplicationInfo().icon)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setContentIntent(content)
                .setAutoCancel(true)
                .setColor(Color.rgb(207, 167, 77))
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setPriority(Notification.PRIORITY_HIGH)
                .build();
        int notificationId = 4000 + (item.equals("gold") ? 0 : 100) + (direction.equals("hi") ? 0 : 10);
        manager.notify(notificationId, notification);
    }

    private static String money(double value) {
        String formatted = String.format(java.util.Locale.US, "%,.0f", value);
        StringBuilder result = new StringBuilder(formatted.length());
        for (char c : formatted.toCharArray()) {
            if (c >= '0' && c <= '9') result.append("۰۱۲۳۴۵۶۷۸۹".charAt(c - '0'));
            else result.append(c == ',' ? '٬' : c);
        }
        return result.toString();
    }

    private static final class Prices {
        Double gold;
        Double coin;
    }

    private static Prices fetchPrices() {
        try {
            JSONObject root = new JSONObject(readJson(POP_URL));
            JSONArray data = root.getJSONArray("data");
            JSONObject goldRecord = null;
            JSONObject coinRecord = null;
            for (int i = 0; i < data.length(); i++) {
                JSONObject record = data.getJSONObject(i);
                String symbol = record.optString("symbol");
                if (symbol.equals("GOLD_18K_IRR")) goldRecord = record;
                else if (symbol.equals("COIN_EMAMI_IRR")) coinRecord = record;
            }
            double gold = number(goldRecord, "price", 1e6, 1e9);
            if (!finite(gold)) throw new Exception("invalid gold price");
            long at = timestamp(goldRecord == null ? null : goldRecord.optString("timestamp"));
            if (at < YEARS_2020 || at > System.currentTimeMillis() + 86400000L) throw new Exception("stale timestamp");
            Prices prices = new Prices();
            prices.gold = gold;
            double coin = number(coinRecord, "price", 1e7, 1e10);
            prices.coin = finite(coin) ? coin : null;
            return prices;
        } catch (Exception ignored) {
            return fetchBackupPrices();
        }
    }

    private static Prices fetchBackupPrices() {
        try {
            JSONObject goldRecord = new JSONObject(readJson(PRICETO_URL + "gold-18k"));
            if (!goldRecord.optBoolean("success", false)) return null;
            double gold = number(goldRecord, "price", 1e7, 1e10) / 10;
            if (!finite(gold) || gold < 1e6 || gold > 1e9) return null;
            long at = timestamp(goldRecord.optString("time"));
            if (at < YEARS_2020 || at > System.currentTimeMillis() + 86400000L) return null;
            Prices prices = new Prices();
            prices.gold = gold;
            try {
                JSONObject coinRecord = new JSONObject(readJson(PRICETO_URL + "coin-emami"));
                double coinRial = number(coinRecord, "price", 1e8, 1e11);
                double coin = coinRial / 10;
                prices.coin = coinRecord.optBoolean("success", false) && coin >= 1e7 && coin <= 1e10 ? coin : null;
            } catch (Exception ignored) { }
            return prices;
        } catch (Exception error) {
            return null;
        }
    }

    private static boolean finite(double value) {
        return !Double.isNaN(value) && !Double.isInfinite(value);
    }

    private static double number(JSONObject record, String key, double min, double max) {
        if (record == null) return Double.NaN;
        double value = record.optDouble(key, Double.NaN);
        return finite(value) && value >= min && value <= max ? value : Double.NaN;
    }

    private static String readJson(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        try {
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(12000);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Cache-Control", "no-cache");
            connection.setRequestProperty("User-Agent", "Goldyab/1.0 Android");
            if (connection.getResponseCode() != 200) throw new Exception("HTTP " + connection.getResponseCode());
            InputStream input = connection.getInputStream();
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int total = 0;
            int count;
            while ((count = input.read(buffer)) != -1) {
                total += count;
                if (total > 1000000) throw new Exception("response too large");
                output.write(buffer, 0, count);
            }
            input.close();
            return output.toString(StandardCharsets.UTF_8.name());
        } finally {
            connection.disconnect();
        }
    }

    private static final Pattern ISO_TIME = Pattern.compile(
            "^(\\d{4})-(\\d{2})-(\\d{2})[T ](\\d{2}):(\\d{2})(?::(\\d{2})(?:\\.\\d+)?)?(?:Z|([+-])(\\d{2}):?(\\d{2}))?$");

    private static long timestamp(String value) {
        if (value == null) return -1;
        Matcher match = ISO_TIME.matcher(value.trim());
        if (!match.matches()) return -1;
        String zone = "UTC";
        if (match.group(7) != null) zone = "GMT" + match.group(7) + match.group(8) + ":" + match.group(9);
        GregorianCalendar calendar = new GregorianCalendar(TimeZone.getTimeZone(zone));
        calendar.setLenient(false);
        calendar.clear();
        calendar.set(Integer.parseInt(match.group(1)), Integer.parseInt(match.group(2)) - 1,
                Integer.parseInt(match.group(3)), Integer.parseInt(match.group(4)), Integer.parseInt(match.group(5)),
                match.group(6) == null ? 0 : Integer.parseInt(match.group(6)));
        try {
            return calendar.getTimeInMillis();
        } catch (IllegalArgumentException error) {
            return -1;
        }
    }
}
