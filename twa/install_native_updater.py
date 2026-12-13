#!/usr/bin/env python3
"""افزودن به‌روزرسان native به پروژه‌ای که Bubblewrap تازه تولید کرده است."""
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
shutil.copy2(ROOT / "native/UpdateActivity.java", JAVA_DIR / "UpdateActivity.java")
shutil.copy2(ROOT / "native/file_paths.xml", XML_DIR / "file_paths.xml")

text = MANIFEST.read_text(encoding="utf-8")
permission = '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n'
if "android.permission.REQUEST_INSTALL_PACKAGES" not in text:
    marker = "<application"
    if marker not in text:
        raise SystemExit("Application element not found")
    text = text.replace(marker, permission + marker, 1)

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
"""
if "com.kevinmehr.goldyab.fileprovider" not in text:
    if "</application>" not in text:
        raise SystemExit("Application closing tag not found")
    text = text.replace("</application>", components + "  </application>", 1)

MANIFEST.write_text(text, encoding="utf-8")
print("Native in-app updater installed.")
