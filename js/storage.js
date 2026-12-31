/**
 * Vintage Cam — IndexedDB Film Roll persistence & settings store.
 * Falls back to in-memory storage if IndexedDB is blocked (e.g. private mode).
 */

const DB_NAME = 'vintage-cam-db';
const DB_VERSION = 1;
const STORE_PHOTOS = 'photos';
const SETTINGS_KEY = 'vintage-cam-settings-v1';

export const DEFAULT_SETTINGS = {
  filmId: 'gold',
  aspectId: '3:4',
  dateFormat: 'ymd',
  grainLevel: 'med',
  leakMode: 'subtle',
  borderStyle: 'none', // 'none' | 'classic'
  exposure: 0, // -1.0 to +1.0
  grid: false,
  sound: true,
  mirrorFront: true,
  autoDownload: false,
  timerSec: 0 // 0 | 3 | 10
};

let dbPromise = null;
const memoryPhotos = new Map();

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
          const store = db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function savePhotoRecord(record) {
  const db = await openDB();
  if (!db) {
    memoryPhotos.set(record.id, record);
    return record;
  }
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      tx.objectStore(STORE_PHOTOS).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => {
        memoryPhotos.set(record.id, record);
        resolve(record);
      };
    } catch (err) {
      memoryPhotos.set(record.id, record);
      resolve(record);
    }
  });
}

export async function getAllPhotoRecords() {
  const db = await openDB();
  if (!db) {
    return Array.from(memoryPhotos.values()).sort((a, b) => b.createdAt - a.createdAt);
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, 'readonly');
      const req = tx.objectStore(STORE_PHOTOS).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a, b) => b.createdAt - a.createdAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deletePhotoRecord(id) {
  memoryPhotos.delete(id);
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      tx.objectStore(STORE_PHOTOS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllPhotoRecords() {
  memoryPhotos.clear();
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      tx.objectStore(STORE_PHOTOS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function estimateStorageLabel() {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const { usage } = await navigator.storage.estimate();
      if (typeof usage === 'number') {
        if (usage < 1024 * 1024) return `${Math.max(1, Math.round(usage / 1024))} KB`;
        return `${(usage / (1024 * 1024)).toFixed(1)} MB`;
      }
    }
  } catch {
    // Ignore storage API errors
  }
  return 'Local';
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota/private mode errors
  }
}
