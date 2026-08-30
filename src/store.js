// 保存層: ツリー構造は localStorage、音声blobは IndexedDB。
import { isValidTree } from './lib/tree.js';

const INDEX_KEY = 'toiroku:index';
const treeKey = (id) => `toiroku:tree:${id}`;
export const audioKey = (treeId, nodeId) => `${treeId}:${nodeId}`;

// ---- ツリー構造 (localStorage) ----

export function loadIndexIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]');
    return Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveIndexIds(ids) {
  localStorage.setItem(INDEX_KEY, JSON.stringify(ids));
}

export function saveTree(tree) {
  localStorage.setItem(treeKey(tree.id), JSON.stringify(tree));
  const ids = loadIndexIds();
  if (!ids.includes(tree.id)) saveIndexIds([...ids, tree.id]);
}

export function loadTree(id) {
  try {
    const obj = JSON.parse(localStorage.getItem(treeKey(id)) ?? 'null');
    return isValidTree(obj) ? obj : null;
  } catch {
    return null;
  }
}

export function deleteTreeRecord(id) {
  localStorage.removeItem(treeKey(id));
  saveIndexIds(loadIndexIds().filter((x) => x !== id));
}

// ---- 音声 (IndexedDB) ----

let dbPromise = null;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('toiroku-audio', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('audio');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function putAudio(key, blob) {
  const db = await openDB();
  const tx = db.transaction('audio', 'readwrite');
  tx.objectStore('audio').put(blob, key);
  await txDone(tx);
}

export async function getAudio(key) {
  const db = await openDB();
  const tx = db.transaction('audio', 'readonly');
  const req = tx.objectStore('audio').get(key);
  await txDone(tx);
  return req.result ?? null;
}

export async function deleteAudios(keys) {
  if (keys.length === 0) return;
  const db = await openDB();
  const tx = db.transaction('audio', 'readwrite');
  for (const k of keys) tx.objectStore('audio').delete(k);
  await txDone(tx);
}
