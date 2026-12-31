import {
  SNAPSHOT_ENCODING_DEFLATE,
  compressDataToBytes,
  decompressDataFromBytes
} from './dataCodec.js';

const DB_NAME = 'jinjian_app_saves';
const DB_VERSION = 1;
const STORE_NAME = 'saves';

export const initDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const saveSnapshot = async (name, data) => {
  // Compress before opening the IndexedDB transaction so it cannot auto-commit while busy.
  const compressedData = compressDataToBytes(data);
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const item = {
      name,
      encoding: SNAPSHOT_ENCODING_DEFLATE,
      compressedData,
      byteLength: compressedData.byteLength,
      timestamp: Date.now()
    };
    const req = store.add(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
};

export const getSnapshots = async () => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const list = req.result
        .sort((a, b) => b.timestamp - a.timestamp)
        .map((item) => ({
          id: item.id,
          name: item.name,
          timestamp: item.timestamp,
          byteLength:
            typeof item.byteLength === 'number'
              ? item.byteLength
              : (item.compressedData?.byteLength ?? null),
          isCompressed: item.encoding === SNAPSHOT_ENCODING_DEFLATE
        }));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
};

export const getSnapshotData = async (id) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => {
      const record = req.result;
      if (!record) {
        resolve(null);
        return;
      }
      try {
        if (record.encoding === SNAPSHOT_ENCODING_DEFLATE && record.compressedData) {
          resolve(decompressDataFromBytes(record.compressedData));
        } else {
          resolve(record.data ?? null);
        }
      } catch (err) {
        reject(err);
      }
    };
    req.onerror = () => reject(req.error);
  });
};

export const deleteSnapshot = async (id) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
};