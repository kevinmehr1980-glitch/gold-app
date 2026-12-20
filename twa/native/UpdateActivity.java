package com.kevinmehr.goldyab;

import android.app.Activity;
import android.app.DownloadManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** دریافت APK نسخه تازه از Release رسمی، نصب با PackageInstaller و باز کردن دوباره برنامه پس از تکمیل. */
public class UpdateActivity extends Activity {
    private static final int UNKNOWN_SOURCES_REQUEST = 81;
    private static final String INSTALL_CALLBACK_ACTION = "com.kevinmehr.goldyab.action.INSTALL_CALLBACK";
    private File apkFile;
    private long downloadId = -1;
    private TextView status;
    private ProgressBar progress;
    private Button retry;
    private BroadcastReceiver receiver;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        buildView();
        startDownload();
    }

    private void buildView() {
        int pad = dp(28);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(pad, pad, pad, pad);
        root.setBackgroundColor(Color.rgb(15, 17, 21));

        progress = new ProgressBar(this);
        root.addView(progress);

        status = new TextView(this);
        status.setText("در حال دریافت نسخه جدید…");
        status.setTextColor(Color.WHITE);
        status.setTextSize(18);
        status.setGravity(Gravity.CENTER);
        status.setPadding(0, dp(24), 0, 0);
        root.addView(status, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        retry = new Button(this);
        retry.setText("تلاش دوباره");
        retry.setOnClickListener(v -> startDownload());
        retry.setVisibility(android.view.View.GONE);
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        buttonParams.topMargin = dp(20);
        root.addView(retry, buttonParams);
        setContentView(root);
    }

    private void startDownload() {
        Uri source = getIntent() == null ? null : getIntent().getData();
        Uri apk = source == null ? null : safeApkUri(source.getQueryParameter("url"));
        if (apk == null) {
            Toast.makeText(this, "نشانی به‌روزرسانی معتبر نیست.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        retry.setVisibility(android.view.View.GONE);
        progress.setVisibility(android.view.View.VISIBLE);
        status.setText("در حال دریافت نسخه جدید…");
        File downloads = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (downloads == null || (!downloads.exists() && !downloads.mkdirs())) {
            showFailure();
            return;
        }
        apkFile = new File(downloads, "goldyab-update.apk");
        if (apkFile.exists() && !apkFile.delete()) {
            showFailure();
            return;
        }

        registerReceiver();
        DownloadManager.Request request = new DownloadManager.Request(apk);
        request.setTitle("به‌روزرسانی طلایاب");
        request.setDescription("دریافت نسخه جدید");
        request.setMimeType("application/vnd.android.package-archive");
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setAllowedOverMetered(true);
        request.setAllowedOverRoaming(false);
        request.setDestinationUri(Uri.fromFile(apkFile));
        try {
            downloadId = ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(request);
        } catch (RuntimeException error) {
            showFailure();
        }
    }

    /** فقط فایل APK موجود در Release رسمی طلایاب قابل دریافت است. */
    private static Uri safeApkUri(String value) {
        if (value == null) return null;
        Uri uri = Uri.parse(value);
        String path = uri.getPath();
        if (!"https".equals(uri.getScheme()) || !"github.com".equals(uri.getHost()) || path == null) return null;
        if (!path.startsWith("/kevinmehr1980-glitch/gold-app/releases/download/") || !path.endsWith(".apk")) return null;
        return uri;
    }

    private void registerReceiver() {
        if (receiver != null) return;
        receiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                if (intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1) == downloadId) checkDownload();
            }
        };
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED);
        else registerReceiver(receiver, filter);
    }

    private void checkDownload() {
        DownloadManager manager = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
        try (Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(downloadId))) {
            if (cursor == null || !cursor.moveToFirst()) { showFailure(); return; }
            int result = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (result == DownloadManager.STATUS_SUCCESSFUL && apkFile.isFile() && apkFile.length() > 0) installApk();
            else if (result != DownloadManager.STATUS_PENDING && result != DownloadManager.STATUS_RUNNING) showFailure();
        } catch (RuntimeException error) {
            showFailure();
        }
    }

    private void installApk() {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            status.setText("برای نصب، اجازه «نصب برنامه‌های ناشناس» را فعال کنید.");
            Intent permission = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName()));
            startActivityForResult(permission, UNKNOWN_SOURCES_REQUEST);
            return;
        }
        progress.setVisibility(android.view.View.VISIBLE);
        status.setText("در حال نصب نسخه جدید…");
        retry.setVisibility(android.view.View.GONE);
        // نوشتن APK در Session و commit با IntentSender به UpdateInstallActivity؛ پس از نصب موفق
        // سیستم آن Activity را با وضعیت STATUS_SUCCESS باز می‌کند و برنامه دوباره باز می‌شود.
        new Thread(this::commitInstallSession).start();
    }

    private void commitInstallSession() {
        PackageInstaller installer = getPackageManager().getPackageInstaller();
        PackageInstaller.Session session = null;
        int sessionId = -1;
        try {
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(
                    PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setSize(apkFile.length());
            sessionId = installer.createSession(params);
            session = installer.openSession(sessionId);
            try (InputStream in = new FileInputStream(apkFile);
                 OutputStream out = session.openWrite("goldyab-update.apk", 0, apkFile.length())) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
                session.fsync(out);
            }
            Intent callback = new Intent(this, UpdateInstallActivity.class).setAction(INSTALL_CALLBACK_ACTION);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT
                    | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent pending = PendingIntent.getActivity(this, 0, callback, flags);
            session.commit(pending.getIntentSender());
            session = null;
            runOnUiThread(() -> {
                if (!isFinishing()) finish();
            });
        } catch (IOException | RuntimeException error) {
            if (session != null) {
                try { session.abandon(); } catch (RuntimeException ignored) { }
                if (sessionId != -1) {
                    try { installer.abandonSession(sessionId); } catch (RuntimeException ignored) { }
                }
            }
            runOnUiThread(this::showFailure);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != UNKNOWN_SOURCES_REQUEST) return;
        if (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls()) installApk();
        else {
            Toast.makeText(this, "بدون این اجازه، نصب درون‌برنامه‌ای ممکن نیست.", Toast.LENGTH_LONG).show();
            finish();
        }
    }

    private void showFailure() {
        progress.setVisibility(android.view.View.GONE);
        status.setText("دریافت یا نصب نسخه جدید ناموفق بود. اتصال اینترنت را بررسی کنید.");
        retry.setVisibility(android.view.View.VISIBLE);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onDestroy() {
        if (receiver != null) {
            try { unregisterReceiver(receiver); } catch (IllegalArgumentException ignored) { }
            receiver = null;
        }
        super.onDestroy();
    }
}
