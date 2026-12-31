/**
 * Vintage Cam — Main application controller.
 * Connects the offline-first WebGL shader engine, IndexedDB film roll,
 * synthesized audio feedback, PWA install flow, and Capacitor native bridge.
 */

import {
  FILMS,
  ASPECT_RATIOS,
  DATE_FORMATS,
  GRAIN_LEVELS,
  LEAK_MODES,
  formatDateStamp,
  getFilmById,
  getGrainMultiplier
} from './films.js';
import { CameraEngine } from './camera-engine.js';
import { cameraAudio } from './audio.js';
import {
  savePhotoRecord,
  getAllPhotoRecords,
  deletePhotoRecord,
  clearAllPhotoRecords,
  estimateStorageLabel,
  loadSettings,
  saveSettings
} from './storage.js';
import {
  vibrate,
  getPlatformLabel,
  ensureNativeCameraPermission,
  savePhotoBlob,
  sharePhotoBlob,
  createInstallManager
} from './platform.js';

const ZOOM_STEPS = [1.0, 1.5, 2.0];
const TIMER_STEPS = [0, 3, 10];

// DOM references
const el = {
  statusDot: document.getElementById('status-dot'),
  hudSubtitle: document.getElementById('hud-subtitle'),
  installBtn: document.getElementById('install-btn'),
  flashBtn: document.getElementById('flash-btn'),
  flashBadge: document.getElementById('flash-badge'),
  timerBtn: document.getElementById('timer-btn'),
  timerBadge: document.getElementById('timer-badge'),
  ratioBtn: document.getElementById('ratio-btn'),
  ratioLabel: document.getElementById('ratio-label'),
  importTopBtn: document.getElementById('import-top-btn'),
  settingsBtn: document.getElementById('settings-btn'),

  stage: document.getElementById('viewfinder-stage'),
  frame: document.getElementById('viewfinder-frame'),
  canvas: document.getElementById('camera-canvas'),
  gridOverlay: document.getElementById('grid-overlay'),
  datePreview: document.getElementById('date-stamp-preview'),
  focusRing: document.getElementById('focus-ring'),
  countdownOverlay: document.getElementById('countdown-overlay'),
  exitImportBtn: document.getElementById('exit-import-btn'),
  zoomBtn: document.getElementById('zoom-btn'),
  dropOverlay: document.getElementById('drop-overlay'),

  fallback: document.getElementById('camera-fallback'),
  fallbackTitle: document.getElementById('fallback-title'),
  fallbackMessage: document.getElementById('fallback-message'),
  retryCamBtn: document.getElementById('retry-cam-btn'),
  fallbackImportBtn: document.getElementById('fallback-import-btn'),

  filmStrip: document.getElementById('film-strip'),
  galleryBtn: document.getElementById('gallery-btn'),
  galleryThumbWrap: document.getElementById('gallery-thumb-wrap'),
  galleryThumbImg: document.getElementById('gallery-thumb-img'),
  galleryEmptyIcon: document.getElementById('gallery-empty-icon'),
  galleryCount: document.getElementById('gallery-count'),
  shutterBtn: document.getElementById('shutter-btn'),
  flipBtn: document.getElementById('flip-btn'),

  fileInput: document.getElementById('file-input'),
  flashOverlay: document.getElementById('flash-overlay'),
  updateBanner: document.getElementById('update-banner'),
  toast: document.getElementById('toast'),
  toastText: document.getElementById('toast-text'),
  toastAction: document.getElementById('toast-action'),

  settingsModal: document.getElementById('settings-modal'),
  dateFormatSeg: document.getElementById('date-format-seg'),
  borderSeg: document.getElementById('border-seg'),
  grainSeg: document.getElementById('grain-seg'),
  leakSeg: document.getElementById('leak-seg'),
  exposureSlider: document.getElementById('exposure-slider'),
  exposureValue: document.getElementById('exposure-value'),
  toggleGrid: document.getElementById('toggle-grid'),
  toggleSound: document.getElementById('toggle-sound'),
  toggleMirror: document.getElementById('toggle-mirror'),
  toggleAutoDownload: document.getElementById('toggle-autodownload'),
  settingsImportBtn: document.getElementById('settings-import-btn'),
  settingsInstallBtn: document.getElementById('settings-install-btn'),
  resetCacheBtn: document.getElementById('reset-cache-btn'),
  appMetaLine: document.getElementById('app-meta-line'),

  galleryModal: document.getElementById('gallery-modal'),
  galleryMeta: document.getElementById('gallery-meta'),
  galleryGrid: document.getElementById('gallery-grid'),
  galleryEmptyState: document.getElementById('gallery-empty-state'),
  clearRollBtn: document.getElementById('clear-roll-btn'),

  lightboxModal: document.getElementById('lightbox-modal'),
  lbFilmName: document.getElementById('lb-film-name'),
  lbDetails: document.getElementById('lb-details'),
  lbImg: document.getElementById('lb-img'),
  lbPrevBtn: document.getElementById('lb-prev-btn'),
  lbNextBtn: document.getElementById('lb-next-btn'),
  lbDeleteBtn: document.getElementById('lb-delete-btn'),
  lbSaveBtn: document.getElementById('lb-save-btn'),
  lbShareBtn: document.getElementById('lb-share-btn'),

  iosGuideModal: document.getElementById('ios-guide-modal')
};

// App state
const state = {
  settings: loadSettings(),
  facingMode: 'environment',
  videoDevices: [],
  currentDeviceId: null,
  stream: null,
  videoEl: null,
  importedImage: null,
  sourceMode: 'none', // 'camera' | 'image' | 'none'
  torchSupported: false,
  flashMode: 'off', // 'off' | 'screen' | 'torch'
  zoomIndex: 0,
  isCapturing: false,
  countdownTimer: null,
  photos: [],
  activeLightboxIndex: -1,
  activeLightboxUrl: null,
  waitingWorker: null,
  toastTimer: null
};

const engine = new CameraEngine(el.canvas);
let installManager = null;

/* ==================== UI Helpers ==================== */
function showToast(message, actionLabel = '', onAction = null, duration = 2600) {
  if (state.toastTimer) clearTimeout(state.toastTimer);
  el.toastText.textContent = message;
  if (actionLabel && onAction) {
    el.toastAction.textContent = actionLabel;
    el.toastAction.hidden = false;
    el.toastAction.onclick = () => {
      el.toast.hidden = true;
      onAction();
    };
  } else {
    el.toastAction.hidden = true;
    el.toastAction.onclick = null;
  }
  el.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, duration);
}

function openModal(modal) {
  modal.hidden = false;
}

function closeModal(modal) {
  modal.hidden = true;
  if (modal === el.lightboxModal && state.activeLightboxUrl) {
    URL.revokeObjectURL(state.activeLightboxUrl);
    state.activeLightboxUrl = null;
    el.lbImg.removeAttribute('src');
  }
}

function getActiveAspect() {
  return ASPECT_RATIOS.find((a) => a.id === state.settings.aspectId) || ASPECT_RATIOS[0];
}

function updateDatePreview() {
  const txt = formatDateStamp(new Date(), state.settings.dateFormat);
  el.datePreview.textContent = txt;
  el.datePreview.hidden = !txt;
}

function updateHud() {
  const film = getFilmById(state.settings.filmId);
  const aspect = getActiveAspect();
  el.hudSubtitle.textContent = `${film.name} · ${aspect.label}`;
  el.ratioLabel.textContent = aspect.label;
  el.gridOverlay.hidden = !state.settings.grid;
  el.timerBadge.textContent = state.settings.timerSec ? `${state.settings.timerSec}S` : 'OFF';
  el.timerBtn.classList.toggle('active', state.settings.timerSec > 0);
  el.flashBadge.textContent = state.flashMode === 'torch' ? 'TORCH' : state.flashMode === 'screen' ? 'ON' : 'OFF';
  el.flashBtn.classList.toggle('active', state.flashMode !== 'off');
  el.zoomBtn.textContent = `${ZOOM_STEPS[state.zoomIndex]}×`;
  el.exitImportBtn.hidden = state.sourceMode !== 'image';

  el.statusDot.classList.remove('live', 'import');
  if (state.sourceMode === 'camera') el.statusDot.classList.add('live');
  if (state.sourceMode === 'image') el.statusDot.classList.add('import');

  updateDatePreview();
}

function syncEngineState() {
  const film = getFilmById(state.settings.filmId);
  const mirror =
    state.sourceMode === 'camera' &&
    state.facingMode === 'user' &&
    state.settings.mirrorFront;
  const leakIntensity =
    state.settings.leakMode === 'off'
      ? 0
      : state.settings.leakMode === 'random'
        ? 0.2
        : 0.12;

  engine.updateState({
    film,
    grainMultiplier: getGrainMultiplier(state.settings.grainLevel),
    exposure: Number(state.settings.exposure) || 0,
    zoom: ZOOM_STEPS[state.zoomIndex],
    mirror,
    leakIntensity
  });
}

function layoutViewfinderFrame() {
  const stageRect = el.stage.getBoundingClientRect();
  const availW = Math.max(80, stageRect.width - 28);
  const availH = Math.max(80, stageRect.height - 20);
  const aspect = getActiveAspect();

  if (!aspect.ratio) {
    el.frame.style.width = `${availW}px`;
    el.frame.style.height = `${availH}px`;
  } else {
    let w = availW;
    let h = w / aspect.ratio;
    if (h > availH) {
      h = availH;
      w = h * aspect.ratio;
    }
    el.frame.style.width = `${Math.floor(w)}px`;
    el.frame.style.height = `${Math.floor(h)}px`;
  }

  engine.resizeToContainer();
}

function updateSettingsUI() {
  // Highlight segmented buttons
  el.dateFormatSeg.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === state.settings.dateFormat);
  });
  el.borderSeg.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.border === state.settings.borderStyle);
  });
  el.grainSeg.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === state.settings.grainLevel);
  });
  el.leakSeg.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === state.settings.leakMode);
  });

  const exp = Number(state.settings.exposure) || 0;
  el.exposureSlider.value = String(exp);
  el.exposureValue.textContent = `${exp > 0 ? '+' : ''}${exp.toFixed(1)}`;
  el.toggleGrid.checked = Boolean(state.settings.grid);
  el.toggleSound.checked = Boolean(state.settings.sound);
  el.toggleMirror.checked = Boolean(state.settings.mirrorFront);
  el.toggleAutoDownload.checked = Boolean(state.settings.autoDownload);

  cameraAudio.setEnabled(state.settings.sound);
}

function persistSettings() {
  saveSettings(state.settings);
  syncEngineState();
  updateHud();
  updateSettingsUI();
}

/* ==================== Dynamic Controls Rendering ==================== */
function renderFilmStrip() {
  el.filmStrip.innerHTML = '';
  for (const film of FILMS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'film-pill';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(film.id === state.settings.filmId));
    btn.style.setProperty('--dot-color', film.accent);
    btn.dataset.filmId = film.id;
    btn.innerHTML = `<span class="dot" aria-hidden="true"></span><span>${film.shortName}</span>`;
    btn.addEventListener('click', () => selectFilm(film.id));
    el.filmStrip.appendChild(btn);
  }
}

function selectFilm(filmId, notify = true) {
  state.settings.filmId = filmId;
  saveSettings(state.settings);
  el.filmStrip.querySelectorAll('.film-pill').forEach((pill) => {
    const active = pill.dataset.filmId === filmId;
    pill.setAttribute('aria-checked', String(active));
    if (active) {
      pill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  });
  syncEngineState();
  updateHud();
  cameraAudio.playDialClick();
  vibrate(8);
  if (notify) {
    const film = getFilmById(filmId);
    showToast(`${film.name}`, '', null, 1100);
  }
}

function cycleFilm(delta) {
  const idx = FILMS.findIndex((f) => f.id === state.settings.filmId);
  const next = (idx + delta + FILMS.length) % FILMS.length;
  selectFilm(FILMS[next].id, true);
}

function renderSegmented(container, items, onPick) {
  container.innerHTML = '';
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = item.label;
    btn.dataset.value = item.id;
    btn.addEventListener('click', () => onPick(item.id));
    container.appendChild(btn);
  }
}

/* ==================== Camera Management ==================== */
function stopCameraStream() {
  if (state.stream) {
    for (const track of state.stream.getTracks()) {
      track.stop();
    }
    state.stream = null;
  }
  state.torchSupported = false;
  if (state.flashMode === 'torch') {
    state.flashMode = 'off';
  }
}

async function applyTorch(on) {
  const track = state.stream?.getVideoTracks?.()[0];
  if (!track || !state.torchSupported) return;
  try {
    await track.applyConstraints({ advanced: [{ torch: Boolean(on) }] });
  } catch {
    // Some devices expose torch capability but reject toggles
  }
}

function getUserMediaWithTimeout(constraints, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const err = new Error('Camera permission timed out. Tap Enable Camera to try again.');
      err.name = 'TimeoutError';
      reject(err);
    }, timeoutMs);

    navigator.mediaDevices.getUserMedia(constraints).then(
      (stream) => {
        if (settled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve(stream);
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function startCamera({ preferredFacing = state.facingMode } = {}) {
  stopCameraStream();
  state.importedImage = null;
  state.sourceMode = 'none';
  showCameraFallback(
    'Starting Camera…',
    'Allow camera permission when prompted, or import any photo from your device.'
  );

  if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    showCameraFallback(
      'HTTPS Required',
      'Android browsers block camera access on insecure HTTP or local file links. Open this app via your HTTPS GitHub Pages URL (or http://localhost).'
    );
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showCameraFallback(
      'Camera Unavailable',
      'This browser or in-app viewer cannot access the camera. Open the link directly in Chrome or Safari, or import a photo below.'
    );
    return;
  }

  // Ensure native Android/iOS runtime camera permission if running inside Capacitor
  const allowed = await ensureNativeCameraPermission();
  if (!allowed) {
    showCameraFallback(
      'Permission Needed',
      'Camera access was denied. Enable Camera permission in your device settings, or import a photo instead.'
    );
    return;
  }

  if (!state.videoEl) {
    state.videoEl = document.createElement('video');
    state.videoEl.autoplay = true;
    state.videoEl.muted = true;
    state.videoEl.playsInline = true;
    state.videoEl.setAttribute('playsinline', '');
    state.videoEl.setAttribute('webkit-playsinline', '');
  }

  const attempts = [
    {
      video: {
        facingMode: { ideal: preferredFacing },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      },
      audio: false
    },
    {
      video: { facingMode: preferredFacing },
      audio: false
    },
    {
      video: true,
      audio: false
    }
  ];

  let stream = null;
  let lastError = null;
  for (const constraints of attempts) {
    try {
      stream = await getUserMediaWithTimeout(constraints, 10000);
      break;
    } catch (err) {
      lastError = err;
      // Don't burn another timeout or re-prompt if user denied or timed out
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.name === 'TimeoutError')) {
        break;
      }
    }
  }

  if (!stream) {
    const msg =
      lastError && (lastError.name === 'NotAllowedError' || lastError.name === 'PermissionDeniedError')
        ? 'Camera permission was blocked. Allow it in your browser/app settings and tap Enable Camera, or import a photo.'
        : lastError && lastError.name === 'NotFoundError'
          ? 'No camera was detected on this device. You can import or drag & drop any photo to apply vintage film looks!'
          : lastError && lastError.name === 'TimeoutError'
            ? lastError.message
            : `Could not start camera (${lastError?.message || 'unknown error'}). Try opening in Chrome over HTTPS, or import a photo instead.`;
    showCameraFallback('Camera Offline', msg);
    updateHud();
    return;
  }

  state.stream = stream;
  state.facingMode = preferredFacing;

  const track = stream.getVideoTracks()[0];
  if (track) {
    const settings = track.getSettings ? track.getSettings() : {};
    if (settings.facingMode) {
      state.facingMode = settings.facingMode;
    }
    state.currentDeviceId = settings.deviceId || null;

    const caps = track.getCapabilities ? track.getCapabilities() : {};
    state.torchSupported = Boolean(caps && caps.torch);
  }

  // Enumerate cameras after permission so labels/counts are accurate
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    state.videoDevices = devices.filter((d) => d.kind === 'videoinput');
    el.flipBtn.disabled = state.videoDevices.length < 2 && !/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  } catch {
    // Non-fatal
  }

  state.videoEl.srcObject = stream;
  try {
    await state.videoEl.play();
  } catch {
    // Wait for metadata / gesture fallback
  }

  state.sourceMode = 'camera';
  el.fallback.hidden = true;
  syncEngineState();
  engine.setSource(
    state.videoEl,
    state.videoEl.videoWidth || 1280,
    state.videoEl.videoHeight || 720
  );
  engine.startLoop();
  updateHud();
  layoutViewfinderFrame();
}

function showCameraFallback(title, message) {
  engine.stopLoop();
  engine.clearSource();
  state.sourceMode = 'none';
  el.fallbackTitle.textContent = title;
  el.fallbackMessage.textContent = message;
  el.fallback.hidden = false;
  updateHud();
}

async function flipCamera() {
  if (state.isCapturing) return;
  cameraAudio.playDialClick();
  vibrate(12);
  const nextFacing = state.facingMode === 'environment' ? 'user' : 'environment';
  await startCamera({ preferredFacing: nextFacing });
  showToast(nextFacing === 'user' ? 'Front Camera' : 'Rear Camera', '', null, 1100);
}

/* ==================== Import Photo Mode ==================== */
function loadImportedFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Please choose an image file.');
    return;
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    stopCameraStream();
    engine.stopLoop();
    state.importedImage = img;
    state.sourceMode = 'image';
    el.fallback.hidden = true;
    syncEngineState();
    engine.setSource(img, img.naturalWidth, img.naturalHeight);
    updateHud();
    layoutViewfinderFrame();
    showToast('Photo loaded — pick a film look and tap Shutter!', '', null, 2400);
    URL.revokeObjectURL(url);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    showToast('Could not read that image.');
  };
  img.src = url;
}

/* ==================== Capture Pipeline ==================== */
function triggerFlashVisual() {
  el.flashOverlay.classList.remove('firing');
  void el.flashOverlay.offsetWidth;
  el.flashOverlay.classList.add('firing');
}

function cancelCountdown() {
  if (state.countdownTimer) {
    clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }
  el.countdownOverlay.hidden = true;
}

async function handleShutterPress() {
  cameraAudio.unlock();

  if (state.countdownTimer) {
    cancelCountdown();
    showToast('Timer canceled', '', null, 1200);
    return;
  }

  if (state.isCapturing) return;
  if (state.sourceMode === 'none') {
    showToast('Enable camera or import a photo first.');
    return;
  }

  const seconds = state.settings.timerSec || 0;
  if (seconds > 0 && state.sourceMode === 'camera') {
    let left = seconds;
    el.countdownOverlay.textContent = String(left);
    el.countdownOverlay.hidden = false;
    cameraAudio.playBeep(false);

    state.countdownTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        cancelCountdown();
        cameraAudio.playBeep(true);
        executeCapture();
      } else {
        el.countdownOverlay.textContent = String(left);
        cameraAudio.playBeep(false);
      }
    }, 1000);
  } else {
    await executeCapture();
  }
}

async function executeCapture() {
  state.isCapturing = true;
  const useScreenFlash = state.sourceMode === 'camera' && state.flashMode === 'screen';

  try {
    if (useScreenFlash) {
      el.flashOverlay.classList.add('screen-flash');
      await new Promise((r) => setTimeout(r, 150));
    }

    cameraAudio.playShutter();
    vibrate(22);

    const film = getFilmById(state.settings.filmId);
    const aspect = getActiveAspect();
    const now = new Date();
    const dateText = formatDateStamp(now, state.settings.dateFormat);

    const { blob, thumbDataUrl, width, height } = await engine.capture({
      aspectRatio: aspect.ratio,
      dateText,
      borderStyle: state.settings.borderStyle,
      leakMode: state.settings.leakMode,
      filmName: film.name
    });

    if (useScreenFlash) {
      el.flashOverlay.classList.remove('screen-flash');
    }
    triggerFlashVisual();

    const id = `vc_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`;
    const record = {
      id,
      blob,
      thumbDataUrl,
      width,
      height,
      filmId: film.id,
      filmName: film.name,
      aspect: aspect.label,
      dateText,
      border: state.settings.borderStyle,
      createdAt: now.getTime()
    };

    await savePhotoRecord(record);
    state.photos.unshift(record);
    updateGalleryThumb(true);

    if (state.settings.autoDownload) {
      await savePhotoBlob(blob, `${id}.jpg`);
    }

    showToast(
      state.settings.autoDownload ? 'Saved to Roll & Device' : 'Saved to Film Roll',
      'View',
      () => openLightbox(0),
      2600
    );
  } catch (err) {
    console.error('Capture failed:', err);
    if (useScreenFlash) el.flashOverlay.classList.remove('screen-flash');
    showToast('Capture failed — please try again.');
  } finally {
    state.isCapturing = false;
  }
}

/* ==================== Film Roll Gallery & Lightbox ==================== */
function updateGalleryThumb(animate = false) {
  const count = state.photos.length;
  el.galleryCount.textContent = String(count);
  el.galleryCount.hidden = count === 0;

  if (count > 0 && state.photos[0].thumbDataUrl) {
    el.galleryThumbImg.src = state.photos[0].thumbDataUrl;
    el.galleryThumbImg.hidden = false;
    el.galleryEmptyIcon.hidden = true;
    if (animate) {
      el.galleryThumbWrap.classList.remove('thumb-pop');
      void el.galleryThumbWrap.offsetWidth;
      el.galleryThumbWrap.classList.add('thumb-pop');
    }
  } else {
    el.galleryThumbImg.hidden = true;
    el.galleryThumbImg.removeAttribute('src');
    el.galleryEmptyIcon.hidden = false;
  }
}

async function renderGallery() {
  const count = state.photos.length;
  el.galleryGrid.innerHTML = '';
  el.galleryEmptyState.hidden = count > 0;
  el.clearRollBtn.hidden = count === 0;

  const usage = await estimateStorageLabel();
  el.galleryMeta.textContent = `${count} ${count === 1 ? 'shot' : 'shots'} · ${usage} on device`;

  state.photos.forEach((photo, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gallery-tile';
    btn.innerHTML = `
      <img src="${photo.thumbDataUrl}" alt="${photo.filmName}" loading="lazy">
      <span class="gallery-tile-tag">${photo.filmName.split(' ')[0]}</span>
    `;
    btn.addEventListener('click', () => openLightbox(idx));
    el.galleryGrid.appendChild(btn);
  });
}

function openGallery() {
  renderGallery();
  openModal(el.galleryModal);
}

function openLightbox(index) {
  if (!state.photos.length) return;
  const clamped = (index + state.photos.length) % state.photos.length;
  const photo = state.photos[clamped];
  state.activeLightboxIndex = clamped;

  if (state.activeLightboxUrl) {
    URL.revokeObjectURL(state.activeLightboxUrl);
  }
  const url = URL.createObjectURL(photo.blob);
  state.activeLightboxUrl = url;

  el.lbImg.src = url;
  el.lbFilmName.textContent = photo.filmName;
  const datePart = photo.dateText || new Date(photo.createdAt).toLocaleDateString();
  el.lbDetails.textContent = `${datePart} · ${photo.width}×${photo.height}`;
  el.lbPrevBtn.hidden = state.photos.length < 2;
  el.lbNextBtn.hidden = state.photos.length < 2;
  openModal(el.lightboxModal);
}

function getActiveLightboxPhoto() {
  if (state.activeLightboxIndex < 0 || state.activeLightboxIndex >= state.photos.length) return null;
  return state.photos[state.activeLightboxIndex];
}

/* ==================== Service Worker & Install Flow ==================== */
function registerServiceWorker() {
  try {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((reg) => {
          if (reg.waiting) {
            state.waitingWorker = reg.waiting;
            el.updateBanner.hidden = false;
          }
          reg.addEventListener('updatefound', () => {
            const worker = reg.installing;
            if (!worker) return;
            worker.addEventListener('statechange', () => {
              if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                state.waitingWorker = worker;
                el.updateBanner.hidden = false;
              }
            });
          });
        })
        .catch((err) => console.warn('SW registration skipped:', err));
    });

    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!reloaded) {
        reloaded = true;
        window.location.reload();
      }
    });
  } catch (err) {
    console.warn('SW unavailable:', err);
  }
}

function updateInstallButtons(status) {
  const showInstall = status.canPrompt || status.isIOSGuide;
  el.installBtn.hidden = !showInstall;
  el.settingsInstallBtn.hidden = !showInstall;
  el.settingsInstallBtn.textContent = status.isIOSGuide
    ? 'Add to Home Screen (iOS)'
    : 'Install Vintage Cam App';
}

async function handleInstallClick() {
  if (!installManager) return;
  const st = installManager.getState();
  if (st.canPrompt) {
    const res = await installManager.prompt();
    if (res.outcome === 'accepted') {
      showToast('Vintage Cam installed!');
    }
  } else if (st.isIOSGuide) {
    openModal(el.iosGuideModal);
  }
}

async function refreshOfflineCache() {
  if (!confirm('Refresh the offline app cache? Your saved Film Roll photos will NOT be deleted.')) {
    return;
  }
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    window.location.reload();
  } catch {
    showToast('Could not refresh cache.');
  }
}

/* ==================== Event Wiring ==================== */
function wireEvents() {
  // Close modal buttons & backdrop taps
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const modal = document.getElementById(btn.dataset.close);
      if (modal) closeModal(modal);
    });
  });

  [el.settingsModal, el.galleryModal, el.iosGuideModal].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  // Top bar controls
  el.installBtn.addEventListener('click', handleInstallClick);
  el.settingsInstallBtn.addEventListener('click', () => {
    closeModal(el.settingsModal);
    handleInstallClick();
  });

  el.flashBtn.addEventListener('click', async () => {
    cameraAudio.playDialClick();
    if (state.torchSupported && state.sourceMode === 'camera') {
      const order = ['off', 'screen', 'torch'];
      state.flashMode = order[(order.indexOf(state.flashMode) + 1) % order.length];
      await applyTorch(state.flashMode === 'torch');
    } else {
      state.flashMode = state.flashMode === 'off' ? 'screen' : 'off';
    }
    updateHud();
    showToast(
      state.flashMode === 'torch'
        ? 'Torch On'
        : state.flashMode === 'screen'
          ? 'Screen Flash On'
          : 'Flash Off',
      '',
      null,
      1100
    );
  });

  el.timerBtn.addEventListener('click', () => {
    const idx = TIMER_STEPS.indexOf(state.settings.timerSec);
    state.settings.timerSec = TIMER_STEPS[(idx + 1) % TIMER_STEPS.length];
    persistSettings();
    cameraAudio.playDialClick();
    showToast(
      state.settings.timerSec ? `Self-Timer: ${state.settings.timerSec}s` : 'Timer Off',
      '',
      null,
      1100
    );
  });

  el.ratioBtn.addEventListener('click', () => {
    const idx = ASPECT_RATIOS.findIndex((a) => a.id === state.settings.aspectId);
    const next = ASPECT_RATIOS[(idx + 1) % ASPECT_RATIOS.length];
    state.settings.aspectId = next.id;
    saveSettings(state.settings);
    updateHud();
    layoutViewfinderFrame();
    cameraAudio.playDialClick();
    showToast(`Aspect Ratio: ${next.label}`, '', null, 1100);
  });

  el.importTopBtn.addEventListener('click', () => el.fileInput.click());
  el.fallbackImportBtn.addEventListener('click', () => el.fileInput.click());
  el.settingsImportBtn.addEventListener('click', () => {
    closeModal(el.settingsModal);
    el.fileInput.click();
  });

  el.fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) loadImportedFile(file);
    e.target.value = '';
  });

  el.settingsBtn.addEventListener('click', () => openModal(el.settingsModal));
  el.retryCamBtn.addEventListener('click', () => startCamera());
  el.exitImportBtn.addEventListener('click', () => startCamera());

  el.zoomBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    state.zoomIndex = (state.zoomIndex + 1) % ZOOM_STEPS.length;
    syncEngineState();
    updateHud();
    cameraAudio.playDialClick();
  });

  // Tap-to-focus visual feedback on viewfinder
  el.frame.addEventListener('click', (e) => {
    if (e.target.closest('button') || state.sourceMode === 'none') return;
    const rect = el.frame.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.focusRing.style.left = `${x}px`;
    el.focusRing.style.top = `${y}px`;
    el.focusRing.classList.remove('show');
    void el.focusRing.offsetWidth;
    el.focusRing.classList.add('show');
  });

  // Desktop drag & drop image developing
  let dragDepth = 0;
  el.frame.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth += 1;
    el.dropOverlay.hidden = false;
  });
  el.frame.addEventListener('dragover', (e) => e.preventDefault());
  el.frame.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) el.dropOverlay.hidden = true;
  });
  el.frame.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    el.dropOverlay.hidden = true;
    const file = e.dataTransfer?.files?.[0];
    if (file) loadImportedFile(file);
  });

  // Main deck controls
  el.shutterBtn.addEventListener('click', handleShutterPress);
  el.galleryBtn.addEventListener('click', openGallery);
  el.flipBtn.addEventListener('click', flipCamera);

  // Settings controls
  renderSegmented(el.dateFormatSeg, DATE_FORMATS, (val) => {
    state.settings.dateFormat = val;
    persistSettings();
  });
  renderSegmented(el.grainSeg, GRAIN_LEVELS, (val) => {
    state.settings.grainLevel = val;
    persistSettings();
  });
  renderSegmented(el.leakSeg, LEAK_MODES, (val) => {
    state.settings.leakMode = val;
    persistSettings();
  });

  el.borderSeg.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.borderStyle = btn.dataset.border;
      persistSettings();
    });
  });

  el.exposureSlider.addEventListener('input', (e) => {
    state.settings.exposure = parseFloat(e.target.value);
    persistSettings();
  });

  el.toggleGrid.addEventListener('change', (e) => {
    state.settings.grid = e.target.checked;
    persistSettings();
  });
  el.toggleSound.addEventListener('change', (e) => {
    state.settings.sound = e.target.checked;
    persistSettings();
    if (state.settings.sound) cameraAudio.playDialClick();
  });
  el.toggleMirror.addEventListener('change', (e) => {
    state.settings.mirrorFront = e.target.checked;
    persistSettings();
  });
  el.toggleAutoDownload.addEventListener('change', (e) => {
    state.settings.autoDownload = e.target.checked;
    persistSettings();
  });

  el.resetCacheBtn.addEventListener('click', refreshOfflineCache);

  // Gallery actions
  el.clearRollBtn.addEventListener('click', async () => {
    if (!state.photos.length) return;
    if (!confirm(`Delete all ${state.photos.length} photos from this device's film roll?`)) return;
    await clearAllPhotoRecords();
    state.photos = [];
    updateGalleryThumb(false);
    renderGallery();
    showToast('Film roll cleared');
  });

  // Lightbox actions
  el.lbPrevBtn.addEventListener('click', () => openLightbox(state.activeLightboxIndex - 1));
  el.lbNextBtn.addEventListener('click', () => openLightbox(state.activeLightboxIndex + 1));

  el.lbSaveBtn.addEventListener('click', async () => {
    const p = getActiveLightboxPhoto();
    if (!p) return;
    const res = await savePhotoBlob(p.blob, `${p.id}.jpg`);
    if (res.message) showToast(res.message);
  });

  el.lbShareBtn.addEventListener('click', async () => {
    const p = getActiveLightboxPhoto();
    if (!p) return;
    const res = await sharePhotoBlob(p.blob, `${p.id}.jpg`, p.filmName);
    if (res.message) showToast(res.message);
  });

  el.lbDeleteBtn.addEventListener('click', async () => {
    const p = getActiveLightboxPhoto();
    if (!p) return;
    if (!confirm('Delete this photo from your film roll?')) return;
    await deletePhotoRecord(p.id);
    state.photos.splice(state.activeLightboxIndex, 1);
    updateGalleryThumb(false);
    if (!el.galleryModal.hidden) renderGallery();
    if (state.photos.length === 0) {
      closeModal(el.lightboxModal);
    } else {
      openLightbox(Math.min(state.activeLightboxIndex, state.photos.length - 1));
    }
    showToast('Photo deleted');
  });

  // Touch swipe inside lightbox
  let swipeStartX = 0;
  el.lightboxModal.addEventListener('touchstart', (e) => {
    swipeStartX = e.changedTouches[0]?.clientX || 0;
  }, { passive: true });
  el.lightboxModal.addEventListener('touchend', (e) => {
    if (state.photos.length < 2) return;
    const dx = (e.changedTouches[0]?.clientX || 0) - swipeStartX;
    if (Math.abs(dx) > 55) {
      openLightbox(state.activeLightboxIndex + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });

  // Update banner
  el.updateBanner.addEventListener('click', () => {
    if (state.waitingWorker) {
      state.waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  });

  // Keyboard shortcuts for desktop/tablet
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select')) return;

    if (e.key === 'Escape') {
      if (!el.lightboxModal.hidden) return closeModal(el.lightboxModal);
      if (!el.settingsModal.hidden) return closeModal(el.settingsModal);
      if (!el.galleryModal.hidden) return closeModal(el.galleryModal);
      if (!el.iosGuideModal.hidden) return closeModal(el.iosGuideModal);
      return;
    }

    if (!el.lightboxModal.hidden) {
      if (e.key === 'ArrowLeft') openLightbox(state.activeLightboxIndex - 1);
      if (e.key === 'ArrowRight') openLightbox(state.activeLightboxIndex + 1);
      return;
    }

    if (!el.settingsModal.hidden || !el.galleryModal.hidden) return;

    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      handleShutterPress();
    } else if (e.key === 'ArrowRight') {
      cycleFilm(1);
    } else if (e.key === 'ArrowLeft') {
      cycleFilm(-1);
    } else if (e.key.toLowerCase() === 'f') {
      flipCamera();
    } else if (e.key.toLowerCase() === 'g') {
      openGallery();
    }
  });

  // Resize & orientation handling
  const ro = new ResizeObserver(() => layoutViewfinderFrame());
  ro.observe(el.stage);
  window.addEventListener('orientationchange', () => {
    setTimeout(layoutViewfinderFrame, 120);
  });

  // Release camera gently when tab/app goes to background, resume cleanly when back
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.sourceMode === 'camera') {
      stopCameraStream();
      engine.stopLoop();
    } else if (!document.hidden && state.sourceMode === 'camera' && !state.stream) {
      startCamera({ preferredFacing: state.facingMode });
    }
  });
}

/* ==================== Bootstrap ==================== */
async function init() {
  window.__VC_BOOTED = true;
  try {
    el.appMetaLine.textContent = `Vintage Cam v2.0 · ${getPlatformLabel()} · ${engine.mode.toUpperCase()} · Private on-device roll`;

    renderFilmStrip();
    wireEvents();
    updateSettingsUI();
    updateHud();
    syncEngineState();
    layoutViewfinderFrame();

    installManager = createInstallManager(updateInstallButtons);
    updateInstallButtons(installManager.getState());
    registerServiceWorker();

    // Check launch shortcut parameters (?mode=gallery / ?mode=import)
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (mode === 'gallery') {
      openGallery();
    }

    // Load Film Roll in parallel so IndexedDB can never block the camera prompt
    getAllPhotoRecords()
      .then((photos) => {
        state.photos = photos;
        updateGalleryThumb(false);
        if (!el.galleryModal.hidden) renderGallery();
      })
      .catch(() => {});

    await startCamera({ preferredFacing: state.facingMode });

    if (mode === 'import') {
      showToast('Tap Import Photo to choose from device', 'Import', () => el.fileInput.click(), 4000);
    }
  } catch (err) {
    console.error('Init failed:', err);
    showCameraFallback('Startup Error', err?.message || 'Could not initialize camera.');
  }
}

init();
