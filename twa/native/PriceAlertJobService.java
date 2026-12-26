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
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** بررسی نرخ با JobScheduler حتی پس از بسته‌شدن رابط وب برنامه (قیمت، درصد، حباب و سود). */
public class PriceAlertJobService extends JobService {
    private static final String RATES_URL = "https://raw.githubusercontent.com/kevinmehr1980-glitch/gold-app/main/data/rates.json";
    private static final String HISTORY_URL = "https://raw.githubusercontent.com/kevinmehr1980-glitch/gold-app/main/data/history.json";
    private static final String POP_URL = "https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/popular.json";
    private static final String PRICETO_URL = "https://api.priceto.day/v1/latest/irr/";
    private static final String CHANNEL_ID = "price_alerts";
    private static final double EMAMI_WEIGHT = 8.133;
    private static final double EMAMI_PURITY = 0.9;
    private static final double GOLD_PURITY = 0.75;
    private static final long TEHRAN_OFFSET_MS = 210L * 60 * 1000;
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
            Prices prices = fetchPrices();
            if (prices == null) return true;
            storeWidgetPrices(prices);
            GoldWidgetProvider.updateWidget(this);
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) return false;
            NotificationManager notifications = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 24 && !notifications.areNotificationsEnabled()) return false;
            JSONObject config = AlertSyncActivity.config(this);
            if (config == null || stopped) return false;
            long now = System.currentTimeMillis();
            if (AlertSyncActivity.isQuietNow(config, now)) return false;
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
                long at = item.equals("gold") ? prices.goldAt : prices.coinAt;
                // نرخ کهنه یا نامعتبر نه هشدار می‌سازد و نه وضعیت عبور قبلی را پاک می‌کند
                if (price == null || !(price > 0) || !Freshness.isAlertFresh(at, now)) continue;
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
                            sendNotification(id, item, dir, price, limit, now);
                            fired.put(id, true);
                            changed = true;
                        }
                    } else if (fired.has(id)) {
                        fired.remove(id);
                        changed = true;
                    }
                }
            }

            boolean goldFresh = prices.gold != null && prices.gold > 0 && Freshness.isAlertFresh(prices.goldAt, now);
            boolean coinFresh = prices.coin != null && prices.coin > 0 && Freshness.isAlertFresh(prices.coinAt, now);

            JSONObject pct = config.optJSONObject("pct");
            if (pct != null && (hasLimit(pct, "up") || hasLimit(pct, "down")
                    || fired.has("gold-pct-up") || fired.has("gold-pct-down"))) {
                Double prevGold = fetchHistoryGold24h(now);
                boolean available = goldFresh && prevGold != null && prevGold > 0;
                double changePct = available ? (prices.gold - prevGold) / prevGold * 100.0 : 0.0;
                for (String dir : new String[]{"up", "down"}) {
                    String id = dir.equals("up") ? "gold-pct-up" : "gold-pct-down";
                    if (!available) continue;
                    double limit = pct.optDouble(dir, Double.NaN);
                    if (!finite(limit) || limit < 0.01) {
                        if (fired.has(id)) { fired.remove(id); changed = true; }
                        continue;
                    }
                    boolean hit = dir.equals("up") ? changePct >= limit : -changePct >= limit;
                    if (hit) {
                        if (!fired.optBoolean(id, false)) {
                            String title = "افزایش ۲۴ ساعته گرم ۱۸ عیار · هشدار طلایاب";
                            String body = (dir.equals("up") ? "افزایش" : "کاهش") + " ۲۴ ساعته گرم ۱۸ عیار به "
                                    + pctText(dir.equals("up") ? changePct : -changePct)
                                    + " رسید. نرخ فعلی: " + money(prices.gold) + " تومان";
                            notifyAlert(id, dir.equals("up") ? 4100 : 4110, title, body, now);
                            fired.put(id, true);
                            changed = true;
                        }
                    } else if (fired.has(id)) {
                        fired.remove(id);
                        changed = true;
                    }
                }
            }

            JSONObject bubble = config.optJSONObject("bubble");
            if (bubble != null && (hasLimit(bubble, "hi") || fired.has("bubble-hi"))) {
                boolean available = goldFresh && coinFresh;
                if (available) {
                    double intrinsic = EMAMI_WEIGHT * (EMAMI_PURITY / GOLD_PURITY) * prices.gold;
                    double bubblePct = intrinsic > 0 ? (prices.coin - intrinsic) / intrinsic * 100.0 : Double.NaN;
                    available = finite(bubblePct);
                    double limit = bubble.optDouble("hi", Double.NaN);
                    if (!finite(limit) || limit < 0.1) {
                        if (fired.has("bubble-hi")) { fired.remove("bubble-hi"); changed = true; }
                    } else if (available) {
                        boolean hit = bubblePct >= limit;
                        if (hit) {
                            if (!fired.optBoolean("bubble-hi", false)) {
                                String title = "حباب سکه امامی · هشدار طلایاب";
                                String body = "حباب سکه امامی به " + pctText(bubblePct) + " رسید (آستانه: "
                                        + pctText(limit) + "). قیمت سکه: " + money(prices.coin) + " تومان";
                                notifyAlert("bubble-hi", 4200, title, body, now);
                                fired.put("bubble-hi", true);
                                changed = true;
                            }
                        } else if (fired.has("bubble-hi")) {
                            fired.remove("bubble-hi");
                            changed = true;
                        }
                    }
                }
            }

            JSONObject profitConfig = config.optJSONObject("profit");
            if (profitConfig != null && (hasLimit(profitConfig, "target") || fired.has("profit-target"))) {
                JSONObject portfolio = config.optJSONObject("portfolio");
                if (portfolio != null && goldFresh) {
                    double weight = portfolio.optDouble("weight", 0);
                    double cost = portfolio.optDouble("cost", 0);
                    double realized = portfolio.optDouble("realizedProfit", 0);
                    if (finite(weight) && finite(cost) && finite(realized)) {
                        double profit = (weight * prices.gold - cost) + realized;
                        double limit = profitConfig.optDouble("target", Double.NaN);
                        if (!finite(limit) || limit < 1) {
                            if (fired.has("profit-target")) { fired.remove("profit-target"); changed = true; }
                        } else if (profit >= limit) {
                            if (!fired.optBoolean("profit-target", false)) {
                                String title = "سود سبد فعال · هشدار طلایاب";
                                String body = "سود سبد فعال به " + money(profit) + " تومان رسید (هدف: "
                                        + money(limit) + " تومان)";
                                notifyAlert("profit-target", 4300, title, body, now);
                                fired.put("profit-target", true);
                                changed = true;
                            }
                        } else if (fired.has("profit-target")) {
                            fired.remove("profit-target");
                            changed = true;
                        }
                    }
                }
            }

            if (changed) preferences.edit().putString(AlertSyncActivity.FIRED, fired.toString()).apply();
            return false;
        } catch (Exception error) {
            return true;
        }
    }

    private static boolean hasLimit(JSONObject object, String key) {
        double limit = object.optDouble(key, Double.NaN);
        return finite(limit) && limit > 0;
    }

    private void sendNotification(String id, String item, String direction, double price, double limit, long now) {
        String title = (item.equals("gold") ? "گرم ۱۸ عیار" : "سکه امامی") + " · هشدار طلایاب";
        String body = (direction.equals("hi") ? "به بالاتر از " : "به پایین‌تر از ") + money(limit)
                + " تومان رسید. قیمت فعلی: " + money(price) + " تومان";
        int notificationId = 4000 + (item.equals("gold") ? 0 : 100) + (direction.equals("hi") ? 0 : 10);
        notifyAlert(id, notificationId, title, body, now);
    }

    private void notifyAlert(String id, int notificationId, String title, String body, long now) {
        showNotification(notificationId, title, body);
        appendHistory(id, title, body, now);
    }

    private void showNotification(int notificationId, String title, String body) {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "هشدارهای طلایاب", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("هشدار قیمت، درصد، حباب و سود طلا و سکه");
            manager.createNotificationChannel(channel);
        }
        if (Build.VERSION.SDK_INT >= 24 && !manager.areNotificationsEnabled()) return;

        String page = TrialSyncActivity.expiresAt(this) > 0L ? "trial.html" : "index.html";
        Intent launch = new Intent(Intent.ACTION_VIEW, Uri.parse("https://kevinmehr1980-glitch.github.io/gold-app/" + page + "?app=android"));
        launch.setClassName(getPackageName(), "com.kevinmehr.goldyab.LauncherActivity");
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent content = PendingIntent.getActivity(this, 0, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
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
        manager.notify(notificationId, notification);
    }

    private void appendHistory(String id, String title, String body, long now) {
        try {
            SharedPreferences prefs = AlertSyncActivity.prefs(this);
            JSONArray previous;
            try {
                previous = new JSONArray(prefs.getString(AlertSyncActivity.HISTORY, "[]"));
            } catch (Exception error) {
                previous = new JSONArray();
            }
            JSONObject entry = new JSONObject();
            entry.put("id", id);
            entry.put("title", title);
            entry.put("body", body);
            entry.put("at", now);
            JSONArray next = new JSONArray();
            next.put(entry);
            for (int i = 0; i < previous.length() && next.length() < 20; i++) next.put(previous.opt(i));
            prefs.edit()
                    .putString(AlertSyncActivity.HISTORY, next.toString())
                    .putString(GoldWidgetProvider.KEY_LAST_ALERT, title + " · " + timeTehran(now))
                    .apply();
        } catch (Exception ignored) { }
    }

    private void storeWidgetPrices(Prices prices) {
        SharedPreferences.Editor edit = AlertSyncActivity.prefs(this).edit();
        if (prices.gold != null && prices.gold > 0) edit.putString(GoldWidgetProvider.KEY_GOLD, money(prices.gold));
        if (prices.coin != null && prices.coin > 0) edit.putString(GoldWidgetProvider.KEY_COIN, money(prices.coin));
        else edit.putString(GoldWidgetProvider.KEY_COIN, "");
        edit.putString(GoldWidgetProvider.KEY_UPDATED, timeTehran(System.currentTimeMillis()));
        edit.apply();
    }

    private static String timeTehran(long at) {
        Calendar calendar = Calendar.getInstance(TimeZone.getTimeZone("GMT+03:30"));
        calendar.setTimeInMillis(at);
        return faDigits(String.format(Locale.US, "%02d:%02d",
                calendar.get(Calendar.HOUR_OF_DAY), calendar.get(Calendar.MINUTE)));
    }

    private static String money(double value) {
        String formatted = String.format(Locale.US, "%,.0f", value);
        StringBuilder result = new StringBuilder(formatted.length());
        for (char c : formatted.toCharArray()) {
            if (c >= '0' && c <= '9') result.append("۰۱۲۳۴۵۶۷۸۹".charAt(c - '0'));
            else result.append(c == ',' ? '٬' : c);
        }
        return result.toString();
    }

    private static String pctText(double value) {
        String formatted = String.format(Locale.US, "%.2f", Math.abs(value));
        if (formatted.endsWith(".00")) formatted = formatted.substring(0, formatted.length() - 3);
        else if (formatted.endsWith("0")) formatted = formatted.substring(0, formatted.length() - 1);
        return faDigits(formatted.replace('.', '٫')) + '٪';
    }

    private static String faDigits(String value) {
        StringBuilder result = new StringBuilder(value.length());
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            result.append(c >= '0' && c <= '9' ? "۰۱۲۳۴۵۶۷۸۹".charAt(c - '0') : c);
        }
        return result.toString();
    }

    private static final class Prices {
        Double gold;
        Double coin;
        long goldAt;
        long coinAt;
    }

    private static Prices fetchPrices() {
        // ترتیب منابع مثل وب: فایل اصلی، سپس پشتیبان الف، آخر پشتیبان ب
        Prices primary = fetchPrimaryPrices();
        if (primary != null) return primary;
        Prices backupA = fetchBackupA();
        if (backupA != null) return backupA;
        return fetchBackupB();
    }

    private static Prices fetchPrimaryPrices() {
        try {
            JSONObject root = new JSONObject(readJson(RATES_URL));
            long now = System.currentTimeMillis();
            long at = timestamp(root.optString("fetchedAt"));
            if (!Freshness.isAcceptableTime(at, now)) return null;
            double gold = number(root, "gold18", Freshness.GOLD18_MIN, Freshness.GOLD18_MAX);
            if (!finite(gold)) return null;
            Prices prices = new Prices();
            prices.gold = gold;
            prices.goldAt = at;
            JSONObject emami = root.optJSONObject("emami");
            double coin = number(emami, "sell", Freshness.COIN_MIN, Freshness.COIN_MAX);
            prices.coin = finite(coin) ? coin : null;
            prices.coinAt = at;
            return prices;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static Prices fetchBackupA() {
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
            long now = System.currentTimeMillis();
            double gold = number(goldRecord, "price", Freshness.GOLD18_MIN, Freshness.GOLD18_MAX);
            long at = timestamp(goldRecord == null ? null : goldRecord.optString("timestamp"));
            if (!finite(gold) || !Freshness.isAcceptableTime(at, now)) return null;
            Prices prices = new Prices();
            prices.gold = gold;
            prices.goldAt = at;
            double coin = number(coinRecord, "price", Freshness.COIN_MIN, Freshness.COIN_MAX);
            long coinAt = timestamp(coinRecord == null ? null : coinRecord.optString("timestamp"));
            prices.coin = finite(coin) ? coin : null;
            prices.coinAt = coinAt > 0 ? coinAt : at;
            return prices;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static Prices fetchBackupB() {
        try {
            long now = System.currentTimeMillis();
            JSONObject goldRecord = new JSONObject(readJson(PRICETO_URL + "gold-18k"));
            if (!goldRecord.optBoolean("success", false)) return null;
            double goldRial = number(goldRecord, "price", 1e7, 1e10);
            if (!finite(goldRial)) return null;
            double gold = goldRial / 10;
            long at = timestamp(goldRecord.optString("time"));
            if (!Freshness.validNumber(gold, Freshness.GOLD18_MIN, Freshness.GOLD18_MAX)
                    || !Freshness.isAcceptableTime(at, now)) return null;
            Prices prices = new Prices();
            prices.gold = gold;
            prices.goldAt = at;
            try {
                JSONObject coinRecord = new JSONObject(readJson(PRICETO_URL + "coin-emami"));
                if (coinRecord.optBoolean("success", false)) {
                    double coinRial = number(coinRecord, "price", 1e8, 1e11);
                    double coin = coinRial / 10;
                    long coinAt = timestamp(coinRecord.optString("time"));
                    prices.coin = Freshness.validNumber(coin, Freshness.COIN_MIN, Freshness.COIN_MAX) ? coin : null;
                    prices.coinAt = coinAt > 0 ? coinAt : at;
                }
            } catch (Exception ignored) { }
            return prices;
        } catch (Exception error) {
            return null;
        }
    }

    /** نرخ مرجع ۲۴ ساعت قبل گرم ۱۸ از تاریخچه؛ نزدیک‌ترین نقطه در فاصله حداکثر ۶ ساعت. */
    private static Double fetchHistoryGold24h(long now) {
        try {
            JSONObject root = new JSONObject(readJson(HISTORY_URL));
            JSONArray points = root.optJSONArray("points");
            if (points == null || points.length() == 0) return null;
            long target = now - 24L * 3600 * 1000;
            long bestDistance = Long.MAX_VALUE;
            double best = Double.NaN;
            for (int i = 0; i < points.length(); i++) {
                JSONArray point = points.optJSONArray(i);
                if (point == null || point.length() < 2) continue;
                double t = point.optDouble(0, Double.NaN);
                double value = point.optDouble(1, Double.NaN);
                if (!finite(t) || !finite(value) || t <= 0 || value <= 0) continue;
                long distance = Math.abs((long) t - target);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = value;
                }
            }
            return finite(best) && bestDistance <= 6L * 3600 * 1000 ? best : null;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static boolean finite(double value) {
        return !Double.isNaN(value) && !Double.isInfinite(value);
    }

    private static double number(JSONObject record, String key, double min, double max) {
        if (record == null) return Double.NaN;
        double value = record.optDouble(key, Double.NaN);
        return Freshness.validNumber(value, min, max) ? value : Double.NaN;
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
