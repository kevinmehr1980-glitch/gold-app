package com.kevinmehr.goldyab;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

/** ویجت صفحه اصلی: آخرین قیمت گرم ۱۸ و سکه امامی، زمان بررسی و آخرین هشدار. */
public class GoldWidgetProvider extends AppWidgetProvider {
    static final String KEY_GOLD = "widget_gold";
    static final String KEY_COIN = "widget_coin";
    static final String KEY_UPDATED = "widget_updated";
    static final String KEY_LAST_ALERT = "widget_last_alert";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        updateWidget(context);
    }

    @Override
    public void onEnabled(Context context) {
        super.onEnabled(context);
        AlertSyncActivity.schedule(context);
        updateWidget(context);
    }

    static void updateWidget(Context context) {
        if (context == null) return;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, GoldWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        RemoteViews views = buildViews(context);
        for (int id : ids) manager.updateAppWidget(id, views);
    }

    private static RemoteViews buildViews(Context context) {
        SharedPreferences prefs = AlertSyncActivity.prefs(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.goldyab_widget);
        String gold = prefs.getString(KEY_GOLD, "");
        String coin = prefs.getString(KEY_COIN, "");
        String updated = prefs.getString(KEY_UPDATED, "");
        String lastAlert = prefs.getString(KEY_LAST_ALERT, "");
        views.setTextViewText(R.id.widget_gold, gold.isEmpty() ? "گرم ۱۸: —" : "گرم ۱۸: " + gold + " تومان");
        views.setTextViewText(R.id.widget_coin, coin.isEmpty() ? "سکه امامی: —" : "سکه امامی: " + coin + " تومان");
        StringBuilder meta = new StringBuilder();
        if (!updated.isEmpty()) meta.append("آخرین بررسی: ").append(updated);
        else meta.append("برای دریافت نرخ، برنامه را باز کنید");
        if (!lastAlert.isEmpty()) meta.append("\n").append(lastAlert);
        views.setTextViewText(R.id.widget_meta, meta.toString());

        String page = TrialSyncActivity.expiresAt(context) > 0L ? "trial.html" : "index.html";
        Intent launch = new Intent(Intent.ACTION_VIEW,
                Uri.parse("https://kevinmehr1980-glitch.github.io/gold-app/" + page + "?app=android"));
        launch.setClassName(context.getPackageName(), "com.kevinmehr.goldyab.LauncherActivity");
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent content = PendingIntent.getActivity(context, 1, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, content);
        return views;
    }
}
