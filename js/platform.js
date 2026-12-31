/**
 * Vintage Cam — Cross-platform adapter for Browser, iOS/Android PWA, Desktop PWA,
 * and Capacitor native Android/iOS shells.
 */

export function isNativeApp() {
  return Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
}

export function isIOS() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isSafari() {
  const ua = navigator.userAgent || '';
  return /Safari/i.test(ua) && !/Chrome|CriOS|Edg|EdgiOS|FxiOS|OPR|Android/i.test(ua);
}

export function isStandalone() {
  if (isNativeApp()) return true;
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  if (window.navigator.standalone === true) return true;
  return false;
}

export function getPlatformLabel() {
  if (isNativeApp()) {
    const p = window.Capacitor?.getPlatform?.() || 'native';
    return `Native App (${p})`;
  }
  if (isStandalone()) return 'Installed App';
  if (isIOS()) return 'Web (iOS)';
  if (/Android/i.test(navigator.userAgent || '')) return 'Web (Android)';
  return 'Web (Desktop)';
}

export function vibrate(ms = 20) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch {
    // Ignore unsupported vibration
  }
}

/**
 * Inside Capacitor Android/iOS shells, explicitly request native camera permission
 * before invoking getUserMedia() so OEM WebViews (Samsung/Xiaomi/etc.) never silently fail.
 */
export async function ensureNativeCameraPermission() {
  if (!isNativeApp()) return true;
  const cameraPlugin = window.Capacitor?.Plugins?.Camera;
  if (!cameraPlugin || !cameraPlugin.checkPermissions) return true;
  try {
    const status = await cameraPlugin.checkPermissions();
    if (status.camera === 'granted') return true;
    const req = await cameraPlugin.requestPermissions({ permissions: ['camera'] });
    return req.camera === 'granted';
  } catch {
    // Fall back to BridgeWebChromeClient prompt on getUserMedia
    return true;
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Base64 conversion failed'));
    reader.readAsDataURL(blob);
  });
}

export async function savePhotoBlob(blob, filename) {
  // Native Capacitor Android/iOS path
  if (isNativeApp() && window.Capacitor?.Plugins?.Filesystem) {
    try {
      const Filesystem = window.Capacitor.Plugins.Filesystem;
      const base64Data = await blobToBase64(blob);
      await Filesystem.writeFile({
        path: `VintageCam/${filename}`,
        data: base64Data,
        directory: 'DOCUMENTS',
        recursive: true
      });
      return { ok: true, message: `Saved to Documents/VintageCam/${filename}` };
    } catch {
      // Fallback to native share sheet if filesystem restricted
      const shared = await sharePhotoBlob(blob, filename, 'Vintage Cam Photo');
      if (shared.ok) return shared;
    }
  }

  // Standard Web / PWA download
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 800);
    if (isIOS() && !isNativeApp()) {
      return { ok: true, message: 'Download started — or tap Share → Save Image' };
    }
    return { ok: true, message: `Saved ${filename}` };
  } catch (err) {
    return { ok: false, message: err?.message || 'Could not save photo' };
  }
}

export async function sharePhotoBlob(blob, filename, title = 'Vintage Cam') {
  // Native Capacitor Share path
  if (isNativeApp() && window.Capacitor?.Plugins?.Filesystem && window.Capacitor?.Plugins?.Share) {
    try {
      const Filesystem = window.Capacitor.Plugins.Filesystem;
      const Share = window.Capacitor.Plugins.Share;
      const base64Data = await blobToBase64(blob);
      const written = await Filesystem.writeFile({
        path: filename,
        data: base64Data,
        directory: 'CACHE'
      });
      await Share.share({
        title,
        url: written.uri,
        dialogTitle: 'Share vintage photo'
      });
      return { ok: true, message: 'Shared!' };
    } catch (err) {
      if (err && /cancel/i.test(String(err.message || err))) {
        return { ok: false, canceled: true, message: '' };
      }
    }
  }

  // Web Share API (iOS Safari, Android Chrome, macOS Safari, modern Edge/Chrome)
  try {
    const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return { ok: true, message: 'Shared!' };
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return { ok: false, canceled: true, message: '' };
    }
  }

  // Graceful fallback to download
  return savePhotoBlob(blob, filename);
}

export function createInstallManager(onChange) {
  let deferredPrompt = null;

  const getState = () => {
    const installed = isStandalone();
    return {
      installed,
      canPrompt: !installed && Boolean(deferredPrompt),
      isIOSGuide: !installed && !deferredPrompt && isIOS()
    };
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    onChange(getState());
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    onChange(getState());
  });

  return {
    getState,
    async prompt() {
      if (!deferredPrompt) return { outcome: 'unavailable' };
      deferredPrompt.prompt();
      const result = await deferredPrompt.userChoice;
      deferredPrompt = null;
      onChange(getState());
      return result;
    }
  };
}
