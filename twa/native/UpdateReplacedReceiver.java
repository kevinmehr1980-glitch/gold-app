package com.kevinmehr.goldyab;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;

/**
 * پشتیبان پس از جایگزینی بسته (MY_PACKAGE_REPLACED): اگر UpdateInstallActivity برنامه را باز نکرده باشد،
 * پس از مکث کوتاه برنامه را باز می‌کند. این مسیر برای به‌روزرسانی از نسخه‌های قدیمی‌تر (۱.۰.۹ و قبل‌تر)
 * که نصب را با ACTION_VIEW انجام می‌دهند هم کمک می‌کند.
 */
public class UpdateReplacedReceiver extends BroadcastReceiver {
    private static final long SELF_RELAUNCH_WINDOW_MS = 15000;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        final PendingResult pending = goAsync();
        final Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                Thread.sleep(1500);
                SharedPreferences prefs = app.getSharedPreferences(UpdateInstallActivity.PREFS, Context.MODE_PRIVATE);
                long last = prefs.getLong(UpdateInstallActivity.KEY_RELAUNCHED_AT, 0);
                if (last > 0 && SystemClock.elapsedRealtime() - last < SELF_RELAUNCH_WINDOW_MS) return;
                Intent launch = app.getPackageManager().getLaunchIntentForPackage(app.getPackageName());
                if (launch == null) return;
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
                app.startActivity(launch);
            } catch (InterruptedException | RuntimeException ignored) {
            } finally {
                pending.finish();
            }
        }).start();
    }
}
