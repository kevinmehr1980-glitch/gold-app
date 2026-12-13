package com.kevinmehr.goldyab;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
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

import androidx.core.content.FileProvider;

import java.io.File;

/** دریافت APK نسخه تازه از Release رسمی و باز کردن نصاب سیستم اندروید. */
public class UpdateActivity extends Activity {
    private static final String APK_MIME = "application/vnd.android.package-archive";
    private static final int UNKNOWN_SOURCES_REQUEST = 81;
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
        request.setMimeType(APK_MIME);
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
        Uri content = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apkFile);
        Intent install = new Intent(Intent.ACTION_VIEW);
        install.setDataAndType(content, APK_MIME);
        install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(install);
        finish();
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
        status.setText("دریافت نسخه جدید ناموفق بود. اتصال اینترنت را بررسی کنید.");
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
