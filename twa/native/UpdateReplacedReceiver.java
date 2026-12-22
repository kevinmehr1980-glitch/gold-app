package com.kevinmehr.goldyab;

import android.app.ActivityManager;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.SystemClock;

/**
 * پس از جایگزینی بسته (MY_PACKAGE_REPLACED) نسخه تازه را باز می‌کند:
 * ۱) تلاش مستقیم برای باز کردن UpdateInstallActivity،
 * ۲) آلارم پشتیبان با PendingIntent تا اگر محدودیت شروع از پس‌زمینه مانع شد، سیستم خودش باز کند،
 * ۳) اگر برنامه تا چند ثانیه پیش‌زمینه نشد، اعلان «به‌روز شد» با لمس باز می‌شود.
 */
public class UpdateReplacedReceiver extends BroadcastReceiver {
    private static final String CHANNEL_ID = "goldyab_update";
    private static final int NOTIFICATION_ID = 4127;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        final PendingResult pending = goAsync();
        final Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                Thread.sleep(600);
                SharedPreferences prefs = app.getSharedPreferences(UpdateInstallActivity.PREFS, Context.MODE_PRIVATE);
                long last = prefs.getLong(UpdateInstallActivity.KEY_RELAUNCHED_AT, 0);
                long now = SystemClock.elapsedRealtime();
                if (!(last > 0 && now >= last && now - last < 8000)) {
                    Intent relaunch = new Intent(app, UpdateInstallActivity.class)
                            .setAction(UpdateInstallActivity.ACTION_RELAUNCH)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                                    | Intent.FLAG_ACTIVITY_CLEAR_TASK
                                    | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
                    try {
                        app.startActivity(relaunch);
                    } catch (RuntimeException ignored) {
                    }
                    try {
                        AlarmManager alarms = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
                        if (alarms != null) {
                            int flags = PendingIntent.FLAG_UPDATE_CURRENT
                                    | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
                            PendingIntent alarmIntent = PendingIntent.getActivity(app, 2, relaunch, flags);
                            alarms.set(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                                    SystemClock.elapsedRealtime() + 900, alarmIntent);
                        }
                    } catch (RuntimeException ignored) {
                    }
                }
                Thread.sleep(4200);
                if (!isForeground(app)) showReadyNotification(app);
            } catch (InterruptedException | RuntimeException ignored) {
            } finally {
                pending.finish();
            }
        }).start();
    }

    private static boolean isForeground(Context app) {
        try {
            ActivityManager manager = (ActivityManager) app.getSystemService(Context.ACTIVITY_SERVICE);
            if (manager == null) return false;
            int pid = android.os.Process.myPid();
            for (ActivityManager.RunningAppProcessInfo info : manager.getRunningAppProcesses()) {
                if (info.pid == pid) {
                    return info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
                }
            }
        } catch (RuntimeException ignored) {
        }
        return false;
    }

    private static void showReadyNotification(Context app) {
        try {
            if (Build.VERSION.SDK_INT >= 33
                    && app.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            NotificationManager manager = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null || !manager.areNotificationsEnabled()) return;
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID, "به‌روزرسانی برنامه", NotificationManager.IMPORTANCE_HIGH);
                channel.setDescription("پیام آماده شدن نسخه تازه");
                manager.createNotificationChannel(channel);
            }
            Intent relaunch = new Intent(app, UpdateInstallActivity.class)
                    .setAction(UpdateInstallActivity.ACTION_OPEN)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT
                    | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent open = PendingIntent.getActivity(app, 3, relaunch, flags);
            Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(app, CHANNEL_ID)
                    : new Notification.Builder(app);
            builder.setSmallIcon(android.R.drawable.ic_popup_sync)
                    .setContentTitle("طلایاب به‌روز شد")
                    .setContentText("برای دیدن نسخه تازه، بزنید.")
                    .setContentIntent(open)
                    .setAutoCancel(true);
            manager.notify(NOTIFICATION_ID, builder.build());
        } catch (RuntimeException ignored) {
        }
    }
}
