package com.kevinmehr.goldyab;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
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
import java.util.Locale;

/**
 * دریافت APK نسخه تازه از آینه GitHub Pages یا Release رسمی با HttpURLConnection،
 * نصب با PackageInstaller و باز کردن دوباره برنامه پس از تکمیل.
 */
public class UpdateActivity extends Activity {
    private static final int UNKNOWN_SOURCES_REQUEST = 81;
    private static final String INSTALL_CALLBACK_ACTION = "com.kevinmehr.goldyab.action.INSTALL_CALLBACK";
    private static final String UPDATE_PREFS = "goldyab.update";
    private static final String KEY_RELAUNCHED_AT = "relaunched_at";
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;
    private static final int MAX_REDIRECTS = 6;
    private static final long MAX_APK_BYTES = 60L * 1024 * 1024;

    private static final int COLOR_BG = Color.rgb(15, 17, 21);
    private static final int COLOR_CARD = Color.rgb(22, 26, 33);
    private static final int COLOR_STROKE = Color.rgb(35, 42, 53);
    private static final int COLOR_GOLD = Color.rgb(212, 169, 67);
    private static final int COLOR_TEXT = Color.rgb(238, 240, 244);
    private static final int COLOR_MUTED = Color.rgb(143, 151, 166);
    private static final int COLOR_DIM = Color.rgb(101, 110, 125);

    private File apkFile;
    private Typeface regular;
    private Typeface bold;
    private TextView titleView;
    private TextView subtitleView;
    private TextView percentView;
    private TextView statusView;
    private ProgressBar progress;
    private LinearLayout actions;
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
        loadFonts();
        buildView();
        readParams();
        startDownload();
    }

    private void loadFonts() {
        try {
            regular = Typeface.createFromAsset(getAssets(), "fonts/Abar-Regular.ttf");
            bold = Typeface.createFromAsset(getAssets(), "fonts/Abar-Bold.ttf");
        } catch (RuntimeException error) {
            regular = Typeface.DEFAULT;
            bold = Typeface.DEFAULT_BOLD;
        }
    }

    private void buildView() {
        getWindow().setStatusBarColor(COLOR_BG);
        getWindow().setNavigationBarColor(COLOR_BG);

        int pad = dp(26);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setPadding(pad, pad, pad, pad);
        root.setBackgroundColor(COLOR_BG);

        TextView brand = text("طلا\u200cیاب", 18, COLOR_GOLD, true);
        brand.setGravity(Gravity.CENTER);
        root.addView(brand, matchWrap());

        titleView = text("دریافت نسخه تازه", 24, COLOR_TEXT, true);
        titleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleParams = matchWrap();
        titleParams.topMargin = dp(12);
        root.addView(titleView, titleParams);

        subtitleView = text("صبر کنید، نسخه تازه در حال آماده\u200cشدن است.", 14, COLOR_MUTED, false);
        subtitleView.setGravity(Gravity.CENTER);
        subtitleView.setLineSpacing(dp(4), 1f);
        LinearLayout.LayoutParams subtitleParams = matchWrap();
        subtitleParams.topMargin = dp(8);
        root.addView(subtitleView, subtitleParams);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER);
        card.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        card.setPadding(dp(22), dp(22), dp(22), dp(22));
        card.setBackground(rounded(COLOR_CARD, 22, COLOR_STROKE, 1));
        LinearLayout.LayoutParams cardParams = matchWrap();
        cardParams.topMargin = dp(24);
        root.addView(card, cardParams);

        percentView = text("۰٪", 34, COLOR_GOLD, true);
        percentView.setGravity(Gravity.CENTER);
        card.addView(percentView, matchWrap());

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgress(0);
        progress.setProgressTintList(ColorStateList.valueOf(COLOR_GOLD));
        progress.setProgressBackgroundTintList(ColorStateList.valueOf(Color.rgb(37, 43, 55)));
        LinearLayout.LayoutParams progressParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(8));
        progressParams.topMargin = dp(16);
        card.addView(progress, progressParams);

        statusView = text("در حال گرفتن نسخه جدید…", 14, COLOR_MUTED, false);
        statusView.setGravity(Gravity.CENTER);
        statusView.setLineSpacing(dp(4), 1f);
        LinearLayout.LayoutParams statusParams = matchWrap();
        statusParams.topMargin = dp(14);
        card.addView(statusView, statusParams);

        actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.VERTICAL);
        actions.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        LinearLayout.LayoutParams actionsParams = matchWrap();
        actionsParams.topMargin = dp(22);
        root.addView(actions, actionsParams);

        retry = makeButton("دوباره امتحان کن", true);
        retry.setOnClickListener(v -> startDownload());
        actions.addView(retry, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));

        browser = makeButton("باز کردن لینک دانلود در مرورگر", false);
        browser.setOnClickListener(v -> openInBrowser());
        LinearLayout.LayoutParams browserParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(50));
        browserParams.topMargin = dp(10);
        actions.addView(browser, browserParams);
        actions.setVisibility(View.GONE);

        setContentView(root);
    }

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private TextView text(String value, float size, int color, boolean isBold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setTypeface(isBold ? bold : regular);
        view.setIncludeFontPadding(false);
        return view;
    }

    private Button makeButton(String label, boolean primary) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setGravity(Gravity.CENTER);
        button.setTypeface(bold);
        button.setTextSize(primary ? 16 : 14);
        button.setStateListAnimator(null);
        button.setPadding(dp(16), 0, dp(16), 0);
        if (primary) {
            button.setTextColor(Color.rgb(27, 21, 5));
            button.setBackground(roundedGradient(
                    Color.rgb(241, 210, 131), Color.rgb(200, 150, 59), 16));
        } else {
            button.setTextColor(Color.rgb(233, 236, 242));
            button.setBackground(rounded(Color.rgb(23, 28, 36), 16, COLOR_STROKE, 1));
        }
        return button;
    }

    private GradientDrawable rounded(int fill, float radiusDp, int strokeColor, int strokeDp) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setShape(GradientDrawable.RECTANGLE);
        drawable.setColor(fill);
        drawable.setCornerRadius(radiusDp * getResources().getDisplayMetrics().density);
        drawable.setStroke(dp(strokeDp), strokeColor);
        return drawable;
    }

    private GradientDrawable roundedGradient(int top, int bottom, float radiusDp) {
        GradientDrawable drawable = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM, new int[]{top, bottom});
        drawable.setShape(GradientDrawable.RECTANGLE);
        drawable.setCornerRadius(radiusDp * getResources().getDisplayMetrics().density);
        return drawable;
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
        expectedSha = sha == null ? "" : sha.trim().toLowerCase(Locale.US).replace("sha256:", "");
    }

    /** فقط APK موجود در Release رسمی طلایاب یا آینه‌های همین مخزن قابل دریافت است. */
    private static String safeApkUri(String value) {
        if (value == null || value.trim().isEmpty()) return null;
        Uri uri = Uri.parse(value);
        String path = uri.getPath();
        if (!"https".equals(uri.getScheme()) || path == null || !path.endsWith(".apk")) return null;
        if (uri.getUserInfo() != null) return null;
        int port = uri.getPort();
        if (port != -1 && port != 443) return null;
        if (path.contains("..") || path.contains("\\") || path.indexOf((char) 0) >= 0) return null;
        String host = uri.getHost();
        if (host == null) return null;
        host = host.toLowerCase(Locale.US);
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

    /** اثر انگشت SHA-256 باید دقیقاً ۶۴ کاراکتر hex باشد؛ نبود آن یعنی به‌روزرسانی تأییدنشده. */
    private static boolean isStrongSha256(String value) {
        return value != null && value.matches("^[0-9a-f]{64}$");
    }

    /** ریدایرکت فقط به میزبان‌های HTTPS متعلق به GitHub/مخزن رسمی مجاز است. */
    private static boolean isAllowedRedirect(String urlString) {
        Uri uri = Uri.parse(urlString);
        if (!"https".equals(uri.getScheme())) return false;
        if (uri.getUserInfo() != null) return false;
        int port = uri.getPort();
        if (port != -1 && port != 443) return false;
        String host = uri.getHost();
        String path = uri.getPath();
        if (host == null || path == null) return false;
        host = host.toLowerCase(Locale.US);
        if (path.contains("..") || path.contains("\\") || path.indexOf((char) 0) >= 0) return false;
        if ("github.com".equals(host)) return path.startsWith("/kevinmehr1980-glitch/gold-app/releases/download/");
        if ("raw.githubusercontent.com".equals(host)) return path.startsWith("/kevinmehr1980-glitch/gold-app/main/apk/");
        if ("kevinmehr1980-glitch.github.io".equals(host)) return path.startsWith("/gold-app/apk/");
        return "objects.githubusercontent.com".equals(host) || "release-assets.githubusercontent.com".equals(host);
    }

    private void startDownload() {
        if (downloading) return;
        if (!isStrongSha256(expectedSha)) {
            Toast.makeText(this, "اثر انگشت به‌روزرسانی معتبر نیست؛ به‌روزرسانی رد شد.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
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
        try {
            if (apkFile.exists() && !apkFile.delete()) {
                showFailure("فایل قدیمی نسخه قبل پاک نشد.");
                return;
            }
        } catch (SecurityException error) {
            showFailure("فایل قدیمی نسخه قبل پاک نشد.");
            return;
        }

        showDownloading();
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

    private void showDownloading() {
        titleView.setText("دریافت نسخه تازه");
        subtitleView.setText("صبر کنید، نسخه تازه در حال دریافت است.");
        subtitleView.setTypeface(regular);
        subtitleView.setTextColor(COLOR_MUTED);
        subtitleView.setVisibility(View.VISIBLE);
        percentView.setVisibility(View.VISIBLE);
        percentView.setText("۰٪");
        percentView.setTextSize(34);
        progress.setVisibility(View.VISIBLE);
        progress.setIndeterminate(false);
        progress.setProgress(0);
        statusView.setVisibility(View.VISIBLE);
        statusView.setTypeface(regular);
        statusView.setTextColor(COLOR_MUTED);
        statusView.setTextSize(14);
        statusView.setText("در حال گرفتن نسخه جدید…");
        actions.setVisibility(View.GONE);
    }

    private void showInstalling() {
        titleView.setText("نصب نسخه تازه");
        subtitleView.setText("پنجره نصب را تأیید کنید؛ برنامه بسته و با نسخه تازه باز می‌شود.");
        subtitleView.setTypeface(regular);
        subtitleView.setTextColor(COLOR_MUTED);
        subtitleView.setVisibility(View.VISIBLE);
        percentView.setVisibility(View.GONE);
        progress.setVisibility(View.VISIBLE);
        progress.setIndeterminate(true);
        statusView.setVisibility(View.GONE);
        actions.setVisibility(View.GONE);
    }

    private void showPermissionNeeded() {
        titleView.setText("اجازه نصب لازم است");
        subtitleView.setText("برای ادامه، «نصب برنامه‌های ناشناس» را برای طلایاب روشن کنید.");
        subtitleView.setTypeface(regular);
        subtitleView.setTextColor(COLOR_MUTED);
        subtitleView.setVisibility(View.VISIBLE);
        percentView.setVisibility(View.GONE);
        progress.setVisibility(View.GONE);
        statusView.setVisibility(View.GONE);
        actions.setVisibility(View.GONE);
    }

    private void showFailure(String message) {
        titleView.setText(message);
        subtitleView.setText("اتصال اینترنت را چک کنید یا دانلود را در مرورگر باز کنید.");
        subtitleView.setTypeface(regular);
        subtitleView.setTextColor(COLOR_MUTED);
        subtitleView.setVisibility(View.VISIBLE);
        percentView.setVisibility(View.GONE);
        progress.setVisibility(View.GONE);
        statusView.setVisibility(lastError.isEmpty() ? View.GONE : View.VISIBLE);
        statusView.setTypeface(regular);
        statusView.setTextColor(COLOR_DIM);
        statusView.setTextSize(11);
        statusView.setText(lastError);
        actions.setVisibility(View.VISIBLE);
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
        runOnUiThread(() -> showFailure("دریافت انجام نشد"));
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
        final String label = attempt > 1
                ? "اتصال دوباره برقرار می‌شود…"
                : "در حال گرفتن نسخه جدید…";
        runOnUiThread(() -> {
            if (statusView.getVisibility() == View.VISIBLE) statusView.setText(label);
        });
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
                    if (!"https".equals(next.getProtocol()) || !isAllowedRedirect(next.toString())) {
                        throw new IOException("نشانی ریدایرکت ناامن");
                    }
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
                        final boolean hasTotal = total > 0;
                        runOnUiThread(() -> {
                            progress.setProgress(seal);
                            if (hasTotal) {
                                percentView.setTextSize(34);
                                percentView.setText(fa(seal) + "٪");
                            } else {
                                percentView.setTextSize(26);
                                percentView.setText(fa(got / (1024 * 1024)) + " مگابایت");
                            }
                            if (statusView.getVisibility() == View.VISIBLE) {
                                statusView.setText("در حال گرفتن نسخه جدید…");
                            }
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
        String actual = sha256(apkFile);
        if (!isStrongSha256(expectedSha) || !expectedSha.equals(actual)) {
            throw new IOException("اثر انگشت فایل مطابقت ندارد");
        }
        verifyDownloadedApk();
    }

    /** بسته دانلودشده باید همان packageId و نسخه‌ای بالاتر از نسخه نصب‌شده داشته باشد. */
    @SuppressWarnings("deprecation")
    private void verifyDownloadedApk() throws IOException {
        PackageManager manager = getPackageManager();
        PackageInfo archive = manager.getPackageArchiveInfo(apkFile.getAbsolutePath(), 0);
        if (archive == null || archive.packageName == null || !getPackageName().equals(archive.packageName)) {
            throw new IOException("بسته APK معتبر نیست");
        }
        long archiveCode = Build.VERSION.SDK_INT >= 28 ? archive.getLongVersionCode() : (long) archive.versionCode;
        PackageInfo installed;
        try {
            installed = manager.getPackageInfo(getPackageName(), 0);
        } catch (PackageManager.NameNotFoundException | RuntimeException error) {
            throw new IOException("نسخه نصب‌شده مشخص نشد");
        }
        long installedCode = Build.VERSION.SDK_INT >= 28 ? installed.getLongVersionCode() : (long) installed.versionCode;
        if (archiveCode <= installedCode) throw new IOException("نسخه APK جدیدتر نیست");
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
        runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                showPermissionNeeded();
                Intent permission = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                startActivityForResult(permission, UNKNOWN_SOURCES_REQUEST);
                return;
            }
            showInstalling();
            // چند مسیر ممکن است پس از نصب برنامه را باز کنند؛ مهر زمان قبلی پاک می‌شود.
            SharedPreferences prefs = getSharedPreferences(UPDATE_PREFS, MODE_PRIVATE);
            prefs.edit().putLong(KEY_RELAUNCHED_AT, 0).apply();
            new Thread(this::commitInstallSession).start();
        });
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
                if (!isFinishing()) {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    finish();
                }
            });
        } catch (IOException | RuntimeException error) {
            if (session != null) {
                try { session.abandon(); } catch (RuntimeException ignored) { }
                if (sessionId != -1) {
                    try { installer.abandonSession(sessionId); } catch (RuntimeException ignored) { }
                }
            }
            runOnUiThread(() -> showFailure("نصب نسخه جدید انجام نشد"));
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
        if (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls()) {
            showInstalling();
            new Thread(this::commitInstallSession).start();
        } else {
            Toast.makeText(this, "تا این اجازه را ندهید، نصب از داخل برنامه ممکن نیست.", Toast.LENGTH_LONG).show();
            finish();
        }
    }

    private static String fa(long value) {
        String raw = String.format(Locale.US, "%d", value);
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            out.append(c >= '0' && c <= '9' ? (char) ('۰' + (c - '0')) : c);
        }
        return out.toString();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
