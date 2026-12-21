package com.kevinmehr.goldyab;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;

/**
 * دریافت APK نسخه تازه از آینه GitHub Pages یا Release رسمی با HttpURLConnection،
 * نصب با PackageInstaller و باز کردن دوباره برنامه پس از تکمیل.
 */
public class UpdateActivity extends Activity {
    private static final int UNKNOWN_SOURCES_REQUEST = 81;
    private static final String INSTALL_CALLBACK_ACTION = "com.kevinmehr.goldyab.action.INSTALL_CALLBACK";
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;
    private static final int MAX_REDIRECTS = 6;
    private static final long MAX_APK_BYTES = 60L * 1024 * 1024;

    private File apkFile;
    private TextView status;
    private ProgressBar progress;
    private Button retry;
    private Button browser;
    private volatile boolean downloading;

    private String primaryUrl = "";
    private String mirrorUrl = "";
    private String rawMirrorUrl = "";
    private String expectedSha = "";
    private String lastError = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        buildView();
        readParams();
        startDownload();
    }

    private void buildView() {
        int pad = dp(28);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(pad, pad, pad, pad);
        root.setBackgroundColor(Color.rgb(15, 17, 21));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        root.addView(progress, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        status = new TextView(this);
        status.setText("در حال گرفتن نسخه جدید…");
        status.setTextColor(Color.WHITE);
        status.setTextSize(18);
        status.setGravity(Gravity.CENTER);
        status.setPadding(0, dp(24), 0, 0);
        root.addView(status, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        retry = new Button(this);
        retry.setText("دوباره امتحان کن");
        retry.setOnClickListener(v -> startDownload());
        retry.setVisibility(View.GONE);
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        buttonParams.topMargin = dp(20);
        root.addView(retry, buttonParams);

        browser = new Button(this);
        browser.setText("باز کردن لینک دانلود در مرورگر");
        browser.setOnClickListener(v -> openInBrowser());
        browser.setVisibility(View.GONE);
        root.addView(browser, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(root);
    }

    private void readParams() {
        Uri source = getIntent() == null ? null : getIntent().getData();
        primaryUrl = safeApkUri(source == null ? null : source.getQueryParameter("url"));
        if (primaryUrl == null) primaryUrl = "";
        mirrorUrl = safeApkUri(source == null ? null : source.getQueryParameter("mirror"));
        if (mirrorUrl == null) mirrorUrl = "";
        rawMirrorUrl = safeApkUri(source == null ? null : source.getQueryParameter("raw"));
        if (rawMirrorUrl == null) rawMirrorUrl = "";
        String sha = source == null ? null : source.getQueryParameter("sha");
        expectedSha = sha == null ? "" : sha.toLowerCase().replace("sha256:", "");
    }

    /** فقط APK موجود در Release رسمی طلایاب یا آینه‌های همین مخزن قابل دریافت است. */
    private static String safeApkUri(String value) {
        if (value == null) return null;
        Uri uri = Uri.parse(value);
        String path = uri.getPath();
        if (!"https".equals(uri.getScheme()) || path == null || !path.endsWith(".apk")) return null;
        String host = uri.getHost();
        if ("github.com".equals(host)) {
            if (!path.startsWith("/kevinmehr1980-glitch/gold-app/releases/download/")) return null;
            return uri.toString();
        }
        if ("kevinmehr1980-glitch.github.io".equals(host)) {
            if (!path.startsWith("/gold-app/apk/")) return null;
            return uri.toString();
        }
        if ("raw.githubusercontent.com".equals(host)) {
            if (!path.startsWith("/kevinmehr1980-glitch/gold-app/main/apk/")) return null;
            return uri.toString();
        }
        return null;
    }

    private void startDownload() {
        if (downloading) return;
        if (primaryUrl.isEmpty() && mirrorUrl.isEmpty() && rawMirrorUrl.isEmpty()) {
            Toast.makeText(this, "نشانی به‌روزرسانی درست نیست.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        File downloads = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (downloads == null || (!downloads.exists() && !downloads.mkdirs())) {
            showFailure("حافظه دستگاه در دسترس نیست.");
            return;
        }
        apkFile = new File(downloads, "goldyab-update.apk");
        if (apkFile.exists() && !apkFile.delete()) {
            showFailure("فایل قدیمی نسخه قبل پاک نشد.");
            return;
        }

        retry.setVisibility(View.GONE);
        browser.setVisibility(View.GONE);
        progress.setVisibility(View.VISIBLE);
        progress.setProgress(0);
        status.setText("در حال گرفتن نسخه جدید…");
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        downloading = true;
        lastError = "";
        // اول آینه‌های بدون ریدایرکت (سریع‌تر و مطمئن‌تر)، بعد Release رسمی.
        final List<String> candidates = new ArrayList<>();
        if (!mirrorUrl.isEmpty()) candidates.add(mirrorUrl);
        if (!rawMirrorUrl.isEmpty() && !rawMirrorUrl.equals(mirrorUrl)) candidates.add(rawMirrorUrl);
        if (!primaryUrl.isEmpty()) candidates.add(primaryUrl);
        new Thread(() -> downloadAll(candidates)).start();
    }

    private void downloadAll(List<String> candidates) {
        StringBuilder errors = new StringBuilder();
        for (String candidate : candidates) {
            for (int attempt = 1; attempt <= 2; attempt++) {
                try {
                    downloadFrom(candidate, attempt);
                    runOnUiThread(this::installApk);
                    return;
                } catch (IOException | RuntimeException failure) {
                    String message = failure.getMessage() == null
                            ? failure.getClass().getSimpleName() : failure.getMessage();
                    if (attempt == 2) {
                        String host = hostOf(candidate);
                        if (errors.length() > 0) errors.append(" | ");
                        errors.append(host).append(": ").append(message);
                    }
                    if (apkFile != null && apkFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        apkFile.delete();
                    }
                    pause(600);
                }
            }
        }
        lastError = errors.toString();
        runOnUiThread(() -> showFailure("نسخه جدید دانلود نشد."));
    }

    private static String hostOf(String url) {
        try {
            return new URL(url).getHost();
        } catch (IOException error) {
            return "?";
        }
    }

    private static void pause(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
    }

    private void downloadFrom(String urlString, int attempt) throws IOException {
        final String label = attempt > 1 ? " (تلاش دوم)" : "";
        runOnUiThread(() -> status.setText("در حال گرفتن نسخه جدید…" + label));
        HttpURLConnection connection = null;
        try {
            String current = urlString;
            for (int redirects = 0; ; redirects++) {
                connection = (HttpURLConnection) new URL(current).openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
                connection.setReadTimeout(READ_TIMEOUT_MS);
                connection.setUseCaches(false);
                connection.setRequestProperty("Accept", "application/octet-stream");
                connection.setRequestProperty("Cache-Control", "no-cache");
                connection.setRequestProperty("User-Agent", "GoldyabUpdater");
                int code = connection.getResponseCode();
                if (code == HttpURLConnection.HTTP_OK) {
                    break;
                }
                if (code == HttpURLConnection.HTTP_MOVED_PERM || code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_SEE_OTHER || code == 307 || code == 308) {
                    String location = connection.getHeaderField("Location");
                    connection.disconnect();
                    if (location == null || location.isEmpty()) throw new IOException("ریدایرکت بدون نشانی");
                    if (redirects >= MAX_REDIRECTS) throw new IOException("ریدایرکت بیش از حد");
                    URL next = new URL(new URL(current), location);
                    if (!"https".equals(next.getProtocol())) throw new IOException("نشانی ناامن");
                    current = next.toString();
                    continue;
                }
                throw new IOException("HTTP " + code);
            }
            long total = connection.getContentLengthLong();
            if (total > MAX_APK_BYTES) throw new IOException("فایل بزرگ‌تر از حد مجاز است");
            try (InputStream in = connection.getInputStream();
                 OutputStream out = new FileOutputStream(apkFile)) {
                byte[] buffer = new byte[64 * 1024];
                long readTotal = 0;
                int lastShown = -1;
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    readTotal += read;
                    if (readTotal > MAX_APK_BYTES) throw new IOException("فایل بزرگ‌تر از حد مجاز است");
                    int shown;
                    if (total > 0) {
                        shown = (int) Math.min(100, readTotal * 100 / total);
                    } else {
                        shown = (int) Math.min(100, readTotal * 100 / (6L * 1024 * 1024));
                    }
                    if (shown != lastShown && (shown - lastShown >= 2 || shown == 100)) {
                        lastShown = shown;
                        final int seal = shown;
                        final long got = readTotal;
                        runOnUiThread(() -> {
                            progress.setProgress(seal);
                            status.setText(total > 0
                                    ? "در حال گرفتن نسخه جدید… " + seal + "٪"
                                    : "در حال گرفتن نسخه جدید… " + (got / (1024 * 1024)) + " مگابایت");
                        });
                    }
                }
                out.flush();
            }
        } finally {
            if (connection != null) connection.disconnect();
        }
        if (apkFile.length() < 1024 * 1024) throw new IOException("فایل دریافتی ناقص است");
        if (!isZipMagic(apkFile)) throw new IOException("فایل دریافتی APK معتبر نیست");
        if (!expectedSha.isEmpty()) {
            String actual = sha256(apkFile);
            if (!expectedSha.equals(actual)) throw new IOException("اثر انگشت فایل مطابقت ندارد");
        }
    }

    private static boolean isZipMagic(File file) {
        try (InputStream in = new FileInputStream(file)) {
            return in.read() == 'P' && in.read() == 'K' && in.read() == 3 && in.read() == 4;
        } catch (IOException error) {
            return false;
        }
    }

    private static String sha256(File file) {
        try (InputStream in = new FileInputStream(file)) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) digest.update(buffer, 0, read);
            StringBuilder hex = new StringBuilder();
            for (byte value : digest.digest()) hex.append(String.format("%02x", value));
            return hex.toString();
        } catch (Exception error) {
            return "";
        }
    }

    private void installApk() {
        downloading = false;
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            status.setText("برای نصب، اجازه «نصب برنامه‌های ناشناس» را روشن کنید.");
            Intent permission = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName()));
            startActivityForResult(permission, UNKNOWN_SOURCES_REQUEST);
            return;
        }
        progress.setVisibility(View.GONE);
        status.setText("در حال نصب نسخه جدید…");
        retry.setVisibility(View.GONE);
        browser.setVisibility(View.GONE);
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
            runOnUiThread(() -> showFailure("نصب نسخه جدید انجام نشد."));
        }
    }

    private void openInBrowser() {
        String target = primaryUrl.isEmpty() ? (mirrorUrl.isEmpty() ? rawMirrorUrl : mirrorUrl) : primaryUrl;
        if (target.isEmpty()) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(target)));
        } catch (RuntimeException error) {
            Toast.makeText(this, "مرورگر در دسترس نیست.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != UNKNOWN_SOURCES_REQUEST) return;
        if (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls()) installApk();
        else {
            Toast.makeText(this, "تا این اجازه را ندهید، نصب از داخل برنامه ممکن نیست.", Toast.LENGTH_LONG).show();
            finish();
        }
    }

    private void showFailure(String message) {
        downloading = false;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        progress.setVisibility(View.GONE);
        status.setText(message + "\nاینترنت را چک کنید یا با دکمه پایین، دانلود را در مرورگر باز کنید."
                + (lastError.isEmpty() ? "" : "\n(" + lastError + ")"));
        retry.setVisibility(View.VISIBLE);
        browser.setVisibility(View.VISIBLE);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
