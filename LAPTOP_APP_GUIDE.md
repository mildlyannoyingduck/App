# 💻 BioScholar 2027 — Windows Laptop Setup & Auto-Build Guide

Since your phone broke, you can now run BioScholar 2027 directly on your laptop as an installable Windows desktop app (`.exe`) or instant PWA!

---

## ⚡ Option 1: Automatic Windows `.exe` via GitHub Actions (Zero Local Installs)

Everything is pre-configured with **GitHub Actions** and **Electron**. You do not need to install anything on your laptop to build the `.exe`.

### How to get your `.exe`:
1. **Push to GitHub:**
   - In AI Studio, tap the **GitHub** button in the chat or toolbar to push your latest code to your GitHub repository.
2. **Open the Actions Tab:**
   - Go to your repository on GitHub (e.g. `https://github.com/your-username/your-repo`).
   - Click on the **Actions** tab at the top.
3. **Watch the Build Run:**
   - You'll see **"Build Windows Laptop App (.exe)"** running automatically (or you can click on it on the left and tap **Run workflow** anytime).
   - It takes about 2 to 3 minutes to compile your app in the cloud on a Windows server.
4. **Download Your `.exe`:**
   - Click on the completed workflow run.
   - Scroll down to the **Artifacts** section at the bottom.
   - Click on **`BioScholar-2027-Windows-Laptop-Installers`** (a zip file containing both the standard installer and a portable `.exe`).
   - Unzip and double-click the `.exe` to run on your laptop!

---

## 🚀 Option 2: Instant Desktop App via Browser PWA (No Waiting)

If you need to use the app right this second while the GitHub build finishes:
1. Open your BioScholar app URL in **Google Chrome**, **Microsoft Edge**, or **Brave** on your laptop.
2. Look at the right side of the address bar:
   - In **Chrome**: Click the little monitor/down-arrow icon that says **"Install BioScholar"**.
   - In **Edge**: Click the three dots `...` > **Apps** > **Install this site as an app**.
3. It immediately pins an icon to your Windows desktop and taskbar, runs in its own window, and works 100% offline with all your timetable and Kavindi assistant features!

---

## 🛠️ Option 3: Build Locally on Your Laptop (Optional)

If you ever want to build the `.exe` directly on your laptop from terminal:
```bash
git clone <your-github-repo-url>
cd <repo-folder>
npm install
npm run package:win
```
Your compiled `.exe` files will be in the `./release` folder:
- `BioScholar 2027 Setup 8.5.2.exe` (Full Windows installer with desktop shortcut & start menu entry)
- `BioScholar 2027 8.5.2.exe` (Portable executable — runs instantly without installation)
