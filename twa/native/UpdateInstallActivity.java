package com.kevinmehr.goldyab;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.widget.Toast;

/**
 * پل وضعیت نصب PackageInstaller: صفحه تأیید سیستم را باز می‌کند و پس از نصب موفق برنامه را دوباره باز می‌کند.
 * بدون رابط کاربری؛ سیستم این Activity را با IntentSender جلسه نصب فراخوانی می‌کند.
 */
public class UpdateInstallActivity extends Activity {
    static final String PREFS = "goldyab.update";
    static final String KEY_RELAUNCHED_AT = "relaunched_at";
    static final String ACTION_RELAUNCH = "com.kevinmehr.goldyab.action.RELAUNCH";
    static final String ACTION_OPEN = "com.kevinmehr.goldyab.action.OPEN_APP";
    private static final long RELAUNCH_WINDOW_MS = 12000;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        handle(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handle(intent);
    }

    private void handle(Intent intent) {
        if (intent == null) { finish(); return; }
        if (ACTION_OPEN.equals(intent.getAction())) {
            launchApp(true);
            finish();
            return;
        }
        if (ACTION_RELAUNCH.equals(intent.getAction())) {
            launchApp(false);
            finish();
            return;
        }
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = extraIntent(intent);
            if (confirm != null) {
                try { startActivity(confirm); } catch (RuntimeException ignored) { }
            }
            finish();
        } else if (status == PackageInstaller.STATUS_SUCCESS) {
            launchApp(false);
            finish();
        } else {
            String message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            String text = status == PackageInstaller.STATUS_FAILURE_ABORTED
                    ? "نصب به‌روزرسانی لغو شد."
                    : "نصب به‌روزرسانی انجام نشد" + (message == null || message.isEmpty() ? "." : ": " + message);
            Toast.makeText(this, text, Toast.LENGTH_LONG).show();
            finish();
        }
    }

    @SuppressWarnings("deprecation")
    private static Intent extraIntent(Intent intent) {
        if (Build.VERSION.SDK_INT >= 33) return intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
        return (Intent) intent.getParcelableExtra(Intent.EXTRA_INTENT);
    }

    /**
     * برنامه نصب‌شده (نسخه تازه) را با تسک تازه باز می‌کند.
     * چند مسیر (نتیجه نصب، گیرنده جایگزینی بسته و آلارم پشتیبان) ممکن است هم‌زمان اینجا برسند؛
     * فقط اولین مسیر در بازه کوتاه باز می‌کند تا برنامه دو بار باز نشود.
     */
    private void launchApp(boolean force) {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        long now = SystemClock.elapsedRealtime();
        long last = prefs.getLong(KEY_RELAUNCHED_AT, 0);
        if (!force && last > 0 && now >= last && now - last < RELAUNCH_WINDOW_MS) return;
        prefs.edit().putLong(KEY_RELAUNCHED_AT, now).commit();

        Intent launch = buildLaunchIntent();
        if (launch == null) return;
        try {
            startActivity(launch);
        } catch (RuntimeException ignored) {
        }
    }

    private Intent buildLaunchIntent() {
        Intent launch = null;
        try {
            launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        } catch (RuntimeException ignored) {
        }
        if (launch == null) {
            launch = new Intent(Intent.ACTION_MAIN);
            launch.addCategory(Intent.CATEGORY_LAUNCHER);
            launch.setClassName(getPackageName(), getPackageName() + ".LauncherActivity");
        }
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return launch;
    }
}
