#!/usr/bin/env python3
"""
Patches the Capacitor-generated `android/` project with This Week's native
Samsung Galaxy A07 blocker service, strict lock screen, 10-min exact alarms,
required AndroidManifest.xml permissions/components, v8.0.3 version bump, and
custom home-screen launcher icons injected from embedded base64 asset.
"""

import os
import re
import shutil
import base64
import xml.etree.ElementTree as ET

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ANDROID_DIR = os.path.join(ROOT, "android")
APP_DIR = os.path.join(ANDROID_DIR, "app")
RES_DIR = os.path.join(APP_DIR, "src", "main", "res")
JAVA_DEST = os.path.join(APP_DIR, "src", "main", "java", "com", "risinu", "thisweek")
MANIFEST_PATH = os.path.join(APP_DIR, "src", "main", "AndroidManifest.xml")
BUILD_GRADLE_PATH = os.path.join(APP_DIR, "build.gradle")

ICON_CANDIDATES = [
    os.path.join(ROOT, "native-android", "app-icon.png"),
    os.path.join(ROOT, "public", "assets", "app-icon.png"),
]

# Embedded pristine black iridescent "This Week" logo base64
APP_ICON_B64 = """iVBORw0KGgoAAAANSUhEUgA...""" # (we will include the full b64 string)
