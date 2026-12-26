#!/usr/bin/env python3
"""افزودن به‌روزرسان و هشدارهای پس‌زمینه به پروژه تازه Bubblewrap."""
from pathlib import Path
import base64
import re
import shutil

ROOT = Path(__file__).resolve().parent
APP = ROOT / "app"
MANIFEST = APP / "src/main/AndroidManifest.xml"
JAVA_DIR = APP / "src/main/java/com/kevinmehr/goldyab"
XML_DIR = APP / "src/main/res/xml"
LAYOUT_DIR = APP / "src/main/res/layout"

if not MANIFEST.is_file():
    raise SystemExit(f"Android manifest not found: {MANIFEST}")

JAVA_DIR.mkdir(parents=True, exist_ok=True)
XML_DIR.mkdir(parents=True, exist_ok=True)
LAYOUT_DIR.mkdir(parents=True, exist_ok=True)
for source in (ROOT / "native").glob("*.java"):
    shutil.copy2(source, JAVA_DIR / source.name)
shutil.copy2(ROOT / "native/file_paths.xml", XML_DIR / "file_paths.xml")
shutil.copy2(ROOT / "native/gold_widget_info.xml", XML_DIR / "gold_widget_info.xml")
shutil.copy2(ROOT / "native/goldyab_widget.xml", LAYOUT_DIR / "goldyab_widget.xml")
FONTS_DIR = APP / "src/main/assets/fonts"
FONTS_DIR.mkdir(parents=True, exist_ok=True)
for font in (ROOT / "fonts").glob("*.ttf"):
    shutil.copy2(font, FONTS_DIR / font.name)

text = MANIFEST.read_text(encoding="utf-8")
permissions = (
    "android.permission.INTERNET",
    "android.permission.REQUEST_INSTALL_PACKAGES",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.RECEIVE_BOOT_COMPLETED",
)
marker = "<application"
if marker not in text:
    raise SystemExit("Application element not found")
for name in permissions:
    if name not in text:
        text = text.replace(marker, f'    <uses-permission android:name="{name}" />\n' + marker, 1)
# Bubblewrap's generated manifest may omit INTERNET (the TWA loads in a browser process); the
# native updater and background price alerts connect directly, so the permission must be present.
if 'android.permission.INTERNET' not in text:
    raise SystemExit("INTERNET permission missing from AndroidManifest.xml")
# اپ فقط HTTPS استفاده می‌کند؛ ارتباط cleartext در کل برنامه ممنوع شود.
if 'android:usesCleartextTraffic="false"' not in text:
    text = text.replace(marker, marker + '\n        android:usesCleartextTraffic="false"', 1)

components = """
    <activity
        android:name=".UpdateActivity"
        android:configChanges="keyboardHidden|orientation|screenSize"
        android:excludeFromRecents="true"
        android:exported="true"
        android:launchMode="singleTop"
        android:theme="@android:style/Theme.Material.NoActionBar">
        <intent-filter>
            <action android:name="android.intent.action.VIEW" />
            <category android:name="android.intent.category.DEFAULT" />
            <category android:name="android.intent.category.BROWSABLE" />
            <data android:scheme="goldyab" android:host="update" />
        </intent-filter>
    </activity>
    <provider
        android:name="androidx.core.content.FileProvider"
        android:authorities="com.kevinmehr.goldyab.fileprovider"
        android:exported="false"
        android:grantUriPermissions="true">
        <meta-data
            android:name="android.support.FILE_PROVIDER_PATHS"
            android:resource="@xml/file_paths" />
    </provider>
    <activity
        android:name=".AlertSyncActivity"
        android:excludeFromRecents="true"
        android:exported="true"
        android:launchMode="singleTop"
        android:theme="@android:style/Theme.Translucent.NoTitleBar">
        <intent-filter>
            <action android:name="android.intent.action.VIEW" />
            <category android:name="android.intent.category.DEFAULT" />
            <category android:name="android.intent.category.BROWSABLE" />
            <data android:scheme="goldyab" android:host="alerts" />
        </intent-filter>
    </activity>
    <activity
        android:name=".TrialSyncActivity"
        android:excludeFromRecents="true"
        android:exported="true"
        android:launchMode="singleTop"
        android:theme="@android:style/Theme.Translucent.NoTitleBar">
        <intent-filter>
            <action android:name="android.intent.action.VIEW" />
            <category android:name="android.intent.category.DEFAULT" />
            <category android:name="android.intent.category.BROWSABLE" />
            <data android:scheme="goldyab" android:host="trial" />
        </intent-filter>
    </activity>
    <service
        android:name=".PriceAlertJobService"
        android:exported="false"
        android:permission="android.permission.BIND_JOB_SERVICE" />
    <activity
        android:name=".UpdateInstallActivity"
        android:excludeFromRecents="true"
        android:exported="false"
        android:launchMode="singleTop"
        android:theme="@android:style/Theme.Translucent.NoTitleBar" />
    <receiver
        android:name=".UpdateReplacedReceiver"
        android:exported="false">
        <intent-filter>
            <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
        </intent-filter>
    </receiver>
    <receiver
        android:name=".GoldWidgetProvider"
        android:exported="false">
        <intent-filter>
            <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
        </intent-filter>
        <meta-data
            android:name="android.appwidget.provider"
            android:resource="@xml/gold_widget_info" />
    </receiver>
"""
if "com.kevinmehr.goldyab.fileprovider" not in text:
    if "</application>" not in text:
        raise SystemExit("Application closing tag not found")
    text = text.replace("</application>", components + "  </application>", 1)
elif ".GoldWidgetProvider" not in text:
    widget_receiver = """    <receiver
        android:name=".GoldWidgetProvider"
        android:exported="false">
        <intent-filter>
            <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
        </intent-filter>
        <meta-data
            android:name="android.appwidget.provider"
            android:resource="@xml/gold_widget_info" />
    </receiver>
"""
    if "</application>" not in text:
        raise SystemExit("Application closing tag not found")
    text = text.replace("</application>", widget_receiver + "  </application>", 1)

# صفحه راه‌انداز بومی (آیکون بزرگ) خاموش شود تا اینتروی خود برنامه بی‌درنگ دیده شود.
RES_DIR = APP / "src/main/res"
BLANK_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
)
splash_files = sorted(RES_DIR.glob("drawable*/splash.*"))
if not splash_files:
    raise SystemExit("Bubblewrap splash drawable not found")
for splash in splash_files:
    if splash.suffix.lower() == ".png":
        splash.write_bytes(BLANK_PNG)
    else:
        splash.unlink()
        (splash.parent / "splash.png").write_bytes(BLANK_PNG)

launch_theme = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.GoldyabLaunch" parent="@android:style/Theme.Translucent.NoTitleBar" />
</resources>
"""
launch_theme_v31 = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.GoldyabLaunch" parent="@android:style/Theme.Translucent.NoTitleBar">
        <item name="android:windowSplashScreenBackground">@color/backgroundColor</item>
        <item name="android:windowSplashScreenAnimatedIcon">@android:color/transparent</item>
        <item name="android:windowSplashScreenAnimationDuration">0</item>
    </style>
</resources>
"""
(RES_DIR / "values").mkdir(parents=True, exist_ok=True)
(RES_DIR / "values-v31").mkdir(parents=True, exist_ok=True)
(RES_DIR / "values/goldyab_launch.xml").write_text(launch_theme, encoding="utf-8")
(RES_DIR / "values-v31/goldyab_launch.xml").write_text(launch_theme_v31, encoding="utf-8")


launcher_index = -1
for needle in (
    'android:name="LauncherActivity"',
    'android:name=".LauncherActivity"',
    'android:name="com.kevinmehr.goldyab.LauncherActivity"',
):
    launcher_index = text.find(needle)
    if launcher_index != -1:
        break
if launcher_index == -1:
    raise SystemExit("LauncherActivity not found in AndroidManifest.xml")
tag_start = text.rfind("<activity", 0, launcher_index)
tag_end = text.find(">", launcher_index)
if tag_start == -1 or tag_end == -1:
    raise SystemExit("LauncherActivity tag is malformed")
tag = text[tag_start:tag_end]
if "android:theme=" in tag:
    tag = re.sub(r'android:theme="[^"]*"', 'android:theme="@style/Theme.GoldyabLaunch"', tag, count=1)
else:
    tag = tag + '\n            android:theme="@style/Theme.GoldyabLaunch"'
text = text[:tag_start] + tag + text[tag_end:]
if 'android:theme="@style/Theme.GoldyabLaunch"' not in text:
    raise SystemExit("Could not set launch theme on LauncherActivity")

MANIFEST.write_text(text, encoding="utf-8")

launcher_path = JAVA_DIR / "LauncherActivity.java"
launcher = launcher_path.read_text(encoding="utf-8")
if "AlertSyncActivity.schedule(this)" not in launcher:
    marker = "super.onCreate(savedInstanceState);"
    if marker not in launcher:
        raise SystemExit("LauncherActivity.onCreate not found")
    launcher = launcher.replace(marker, marker + "\n        AlertSyncActivity.schedule(this);", 1)
    launcher_path.write_text(launcher, encoding="utf-8")

# فقط تریال: شناسه پایدار دستگاه در # نشانی اجرا (به سرور GitHub Pages فرستاده نمی‌شود)
launcher = launcher_path.read_text(encoding="utf-8")
needle = "Uri uri = super.getLaunchingUrl();"
if needle not in launcher:
    raise SystemExit("LauncherActivity.getLaunchingUrl not found")
launcher = launcher.replace(needle, needle + """
        if (String.valueOf(uri.getPath()).endsWith("/trial.html")) {
            String did = android.provider.Settings.Secure.getString(
                    getContentResolver(), android.provider.Settings.Secure.ANDROID_ID);
            uri = uri.buildUpon().encodedFragment("did=" + did).build();
        }""", 1)
launcher_path.write_text(launcher, encoding="utf-8")

print("Native in-app updater and background price alerts installed.")
