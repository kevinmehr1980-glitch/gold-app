#!/usr/bin/env python3
"""افزودن به‌روزرسان و هشدارهای پس‌زمینه به پروژه تازه Bubblewrap."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent
APP = ROOT / "app"
MANIFEST = APP / "src/main/AndroidManifest.xml"
JAVA_DIR = APP / "src/main/java/com/kevinmehr/goldyab"
XML_DIR = APP / "src/main/res/xml"

if not MANIFEST.is_file():
    raise SystemExit(f"Android manifest not found: {MANIFEST}")

JAVA_DIR.mkdir(parents=True, exist_ok=True)
XML_DIR.mkdir(parents=True, exist_ok=True)
for source in (ROOT / "native").glob("*.java"):
    shutil.copy2(source, JAVA_DIR / source.name)
shutil.copy2(ROOT / "native/file_paths.xml", XML_DIR / "file_paths.xml")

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
"""
if "com.kevinmehr.goldyab.fileprovider" not in text:
    if "</application>" not in text:
        raise SystemExit("Application closing tag not found")
    text = text.replace("</application>", components + "  </application>", 1)

MANIFEST.write_text(text, encoding="utf-8")

launcher_path = JAVA_DIR / "LauncherActivity.java"
launcher = launcher_path.read_text(encoding="utf-8")
if "AlertSyncActivity.schedule(this)" not in launcher:
    marker = "super.onCreate(savedInstanceState);"
    if marker not in launcher:
        raise SystemExit("LauncherActivity.onCreate not found")
    launcher = launcher.replace(marker, marker + "\n        AlertSyncActivity.schedule(this);", 1)
    launcher_path.write_text(launcher, encoding="utf-8")

print("Native in-app updater and background price alerts installed.")
