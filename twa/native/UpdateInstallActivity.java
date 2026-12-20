package com.kevinmehr.goldyab;

import android.app.Activity;
import android.content.Intent;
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
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = extraIntent(intent);
            if (confirm != null) {
                try { startActivity(confirm); } catch (RuntimeException ignored) { }
            }
            finish();
        } else if (status == PackageInstaller.STATUS_SUCCESS) {
            launchApp();
        } else {
            String message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            String text = status == PackageInstaller.STATUS_FAILURE_ABORTED
                    ? "نصب به‌روزرسانی لغو شد."
                    : "نصب به‌روزرسانی ناموفق بود" + (message == null || message.isEmpty() ? "." : ": " + message);
            Toast.makeText(this, text, Toast.LENGTH_LONG).show();
            finish();
        }
    }

    @SuppressWarnings("deprecation")
    private static Intent extraIntent(Intent intent) {
        if (Build.VERSION.SDK_INT >= 33) return intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
        return (Intent) intent.getParcelableExtra(Intent.EXTRA_INTENT);
    }

    /** برنامه نصب‌شده (نسخه تازه) را با تسک تازه باز می‌کند. */
    private void launchApp() {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putLong(KEY_RELAUNCHED_AT, SystemClock.elapsedRealtime()).commit();
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
            try { startActivity(launch); } catch (RuntimeException ignored) { }
        }
        finish();
    }
}
