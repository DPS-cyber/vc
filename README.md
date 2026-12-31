# Vintage Cam v2.0

An **offline-first, cross-device retro film camera** that works everywhere — directly as an installable app on **iPhone, iPad, Android, Windows, macOS, Linux, and ChromeOS**, **and** automatically compiles into a native **Android `.apk`** via GitHub Actions (no Android Studio required).

---

## What Was Fixed From the Original App

The original `vc-main` GitHub Pages app had several bugs that broke installation and cross-device use:

1. **Broken install & offline cache:** both `manifest.json` (`start_url`) and `sw.js` (`ASSETS`) pointed to `cam.html`, which did not exist — installing opened a 404 and the service worker never registered.
2. **External Three.js CDN dependency:** it downloaded `three.js` from `cdnjs` just to run a 15-line shader, failing completely without internet. Replaced with a **zero-dependency native WebGL1 engine** (plus automatic Canvas 2D fallback).
3. **Stretched video & hardcoded capture:** added proper `object-fit: cover` UV scaling, live resize/orientation handling, full-resolution cropped capture (up to 2048px), front/rear camera switching with optional selfie mirror, and a real live quartz date stamp (no longer hardcoded to `'26 02 22`).
4. **Icon sizing & masking:** original `icon-512.png` was actually `500×500` with transparent rounded corners marked `"maskable"`. Generated exact `192`, `512`, full-bleed `maskable`, `180` `apple-touch-icon`, and `32` favicon icons while keeping the original emblem crisp and white.
5. **No persistence or device flexibility:** added an on-device **IndexedDB Film Roll**, **Import / Drag-and-Drop Photo** editing (works even on PCs without a webcam!), 6 vintage film stocks, self-timer, exposure, grain, light leaks, instant white border frame, synthesized shutter sound, keyboard shortcuts, and native Capacitor Android integration.

---

## How to Install on Every Device

### 1. Android (two options)
- **Native APK (no browser chrome):** Push this repo to GitHub → open the **Actions** tab → click the latest **Build Android APK (Capacitor)** run → download `VintageCam-Android-APK` (`VintageCam-debug.apk`) and install it on your phone.
- **Instant App (PWA):** Open the GitHub Pages URL in Chrome → tap **Install** (or menu → **Install app**).

### 2. iPhone & iPad (iOS / iPadOS)
1. Open the GitHub Pages URL in **Safari**.
2. Tap **Install** (top bar) for the guided sheet — or tap **Share ↑** → **Add to Home Screen** → **Add**.
3. Launches fullscreen and works offline!

*(Optional: if you have a Mac with Xcode, you can also run `npm install && npm run build:web && npx cap add ios && npx cap open ios` to build a native iOS app from this exact codebase.)*

### 3. Windows, macOS, Linux & ChromeOS
- Open the GitHub Pages URL in **Chrome** or **Edge** → click **Install** in the top bar (or the install icon in the address bar).
- Launches as its own standalone app window with keyboard shortcuts:
  - `Space` / `Enter` — Shutter
  - `←` / `→` — Switch film stock
  - `F` — Flip camera
  - `G` — Open Film Roll
  - `Esc` — Close modal/viewer
- Drag and drop any image file onto the viewfinder to develop it with vintage film looks — even without a webcam!

---

## GitHub Setup (2 Minutes)

1. Upload or push all files in this folder to your GitHub repository (`main` branch).
2. In your repository on GitHub, go to **Settings → Pages**:
   - Either set **Source** to **GitHub Actions** (uses `.github/workflows/pages.yml`), **or**
   - Set **Source** to **Deploy from a branch** → `main` / `/ (root)` (also works immediately because there is no required web build step!).
3. Go to the **Actions** tab — **Build Android APK (Capacitor)** runs automatically and produces a downloadable `VintageCam-debug.apk`.
   - Tagging a release (e.g. `v2.0.0`) automatically attaches the APK to that GitHub Release!

---

## Local Development

```bash
# Run locally (no npm install required for the web app!)
node scripts/serve.mjs
# Open http://localhost:4173
```

Optional Capacitor commands (requires Node 22+; Android SDK/Java 21 only needed if building APK locally instead of on GitHub Actions):

```bash
npm install
npm run build:web       # Copies clean web app into ./dist
npm run cap:add:android # Generates ./android project
npm run android:prep    # Syncs dist + patches CAMERA permission & icon bg
```

---

## Included Features

- **6 Film Stocks:** Kodak Gold 200, Portra 400, Fuji Superia 400, CineStill 800T (with warm highlight halation), Kodak Tri-X 400 (B&W), Polaroid SX-70
- **Controls:** Front/rear camera flip, screen flash & hardware torch (when supported), `1× / 1.5× / 2×` digital zoom, `3s / 10s` self-timer, `3:4 / 1:1 / 4:3 / 16:9 / FULL` aspect ratios, tap-to-focus reticle, rule-of-thirds grid
- **Vintage Customization:** Live quartz date stamp (`'YY MM DD`, `MM DD 'YY`, `DD.MM.YYYY`, or `OFF`), Classic White instant-film border, grain level, subtle/random light leaks, `-1.0` to `+1.0` EV exposure, synthesized Web Audio shutter sound
- **Private Local Film Roll:** Stored entirely on-device in IndexedDB with lightbox viewer, swipe/arrow navigation, Save, Share, Delete, and Clear All

---

## License

Apache License 2.0 — see [LICENSE](./LICENSE). Original app structure derived from `vc-main` and substantially rewritten in v2.0 for offline-first cross-device use and native Capacitor packaging.
