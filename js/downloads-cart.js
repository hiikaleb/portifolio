import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
  query,
  orderBy,
  limit,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  auth,
  db,
  OperationType,
  handleFirestoreError,
} from './firebase.js';
import { onHiKalebAuth } from './auth.js';
import { normalizeDownloadType, getDownloadTypeLabel } from './content-defaults.js';

const CART_STORAGE_KEY = 'hikalebDownloadCart_v1';
const HISTORY_STORAGE_KEY = 'hikalebDownloadHistory_v1';
const MAX_HISTORY_ENTRIES = 60;
const MAX_CART_ITEMS = 40;

let cartItems = [];
let historyEntries = [];
let activeUid = null;
let syncedUid = null;
const listeners = new Set();

function sanitizeDocId(raw, fallbackPrefix = 'dl') {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function readLocalJson(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignora restrição de armazenamento
  }
}

function normalizeCartPayload(item) {
  const type = normalizeDownloadType(item?.type, item?.badge);
  const itemId = sanitizeDocId(item?.itemId || item?.id, 'item');
  return {
    itemId,
    name: String(item?.name || 'Recurso hi_kaleb').trim().slice(0, 100) || 'Recurso hi_kaleb',
    type: String(type).slice(0, 40),
    typeLabel: String(item?.typeLabel || getDownloadTypeLabel(type)).trim().slice(0, 50) || 'Packs',
    version: String(item?.version || 'v1.0').trim().slice(0, 30) || 'v1.0',
    size: String(item?.size || '—').trim().slice(0, 30),
    program: String(item?.program || 'Qualquer editor').trim().slice(0, 60),
    fileUrl: String(item?.fileUrl || '/contato').trim().slice(0, 300) || '/contato',
    addedAtMs: Number(item?.addedAtMs) || Date.now(),
  };
}

function normalizeHistoryPayload(entry) {
  const type = normalizeDownloadType(entry?.type, entry?.badge);
  const itemId = sanitizeDocId(entry?.itemId || entry?.id, 'item');
  const entryId = sanitizeDocId(
    entry?.entryId || `dlh-${itemId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    'dlh'
  ).slice(0, 80);
  return {
    entryId,
    itemId,
    name: String(entry?.name || 'Recurso hi_kaleb').trim().slice(0, 100) || 'Recurso hi_kaleb',
    type: String(type).slice(0, 40),
    typeLabel: String(entry?.typeLabel || getDownloadTypeLabel(type)).trim().slice(0, 50) || 'Packs',
    version: String(entry?.version || 'v1.0').trim().slice(0, 30) || 'v1.0',
    size: String(entry?.size || '—').trim().slice(0, 30),
    program: String(entry?.program || 'Qualquer editor').trim().slice(0, 60),
    fileUrl: String(entry?.fileUrl || '/contato').trim().slice(0, 300) || '/contato',
    downloadedAtMs: Number(entry?.downloadedAtMs) || Date.now(),
  };
}

function toMillis(ts, fallback = Date.now()) {
  if (!ts) return fallback;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.toDate === 'function') return ts.toDate().getTime();
  const n = Number(ts);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function hydrateInitialFromLocal() {
  cartItems = readLocalJson(CART_STORAGE_KEY, []).map(normalizeCartPayload).slice(0, MAX_CART_ITEMS);
  historyEntries = readLocalJson(HISTORY_STORAGE_KEY, [])
    .map(normalizeHistoryPayload)
    .sort((a, b) => b.downloadedAtMs - a.downloadedAtMs)
    .slice(0, MAX_HISTORY_ENTRIES);
}

hydrateInitialFromLocal();

function notifySubscribers() {
  const snapshot = {
    cart: getCartItems(),
    history: getHistoryEntries(),
    isSignedIn: Boolean(activeUid),
  };
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch (err) {
      console.error(err);
    }
  });
}

export function subscribeDownloadVault(callback) {
  listeners.add(callback);
  try {
    callback({
      cart: getCartItems(),
      history: getHistoryEntries(),
      isSignedIn: Boolean(activeUid),
    });
  } catch (err) {
    console.error(err);
  }
  return () => listeners.delete(callback);
}

export function getCartItems() {
  return [...cartItems];
}

export function getHistoryEntries() {
  return [...historyEntries];
}

export function isInCart(itemId) {
  const cleanId = sanitizeDocId(itemId);
  return cartItems.some((c) => c.itemId === cleanId);
}

async function syncCartItemToRemote(uid, payload) {
  if (!uid) return;
  const path = `users/${uid}/download_cart/${payload.itemId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'download_cart', payload.itemId), {
      itemId: payload.itemId,
      name: payload.name,
      type: payload.type,
      typeLabel: payload.typeLabel,
      version: payload.version,
      size: payload.size,
      program: payload.program,
      fileUrl: payload.fileUrl,
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteCartItemRemote(uid, itemId) {
  if (!uid) return;
  const cleanId = sanitizeDocId(itemId);
  const path = `users/${uid}/download_cart/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'download_cart', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function syncHistoryEntryToRemote(uid, entry) {
  if (!uid) return;
  const path = `users/${uid}/download_history/${entry.entryId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'download_history', entry.entryId), {
      entryId: entry.entryId,
      itemId: entry.itemId,
      name: entry.name,
      type: entry.type,
      typeLabel: entry.typeLabel,
      version: entry.version,
      size: entry.size,
      program: entry.program,
      fileUrl: entry.fileUrl,
      downloadedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteHistoryEntryRemote(uid, entryId) {
  if (!uid) return;
  const cleanId = sanitizeDocId(entryId);
  const path = `users/${uid}/download_history/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'download_history', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function loadAndMergeFromFirestore(uid) {
  if (!uid) return;
  const cartCol = collection(db, 'users', uid, 'download_cart');
  const histCol = collection(db, 'users', uid, 'download_history');

  let remoteCart = [];
  let remoteHist = [];

  try {
    const cartSnap = await getDocs(cartCol);
    cartSnap.forEach((snap) => {
      const data = snap.data() || {};
      remoteCart.push(normalizeCartPayload({ ...data, itemId: snap.id, addedAtMs: toMillis(data.addedAt) }));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/download_cart`);
  }

  try {
    const histSnap = await getDocs(query(histCol, orderBy('downloadedAt', 'desc'), limit(MAX_HISTORY_ENTRIES)));
    histSnap.forEach((snap) => {
      const data = snap.data() || {};
      remoteHist.push(
        normalizeHistoryPayload({ ...data, entryId: snap.id, downloadedAtMs: toMillis(data.downloadedAt) })
      );
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/download_history`);
  }

  const localCart = [...cartItems];
  const mergedCartMap = new Map();
  remoteCart.forEach((it) => mergedCartMap.set(it.itemId, it));

  const missingRemoteCart = [];
  localCart.forEach((it) => {
    if (!mergedCartMap.has(it.itemId)) {
      mergedCartMap.set(it.itemId, it);
      missingRemoteCart.push(it);
    }
  });

  const mergedHistMap = new Map();
  remoteHist.forEach((en) => mergedHistMap.set(en.entryId, en));
  const missingRemoteHist = [];
  historyEntries.forEach((en) => {
    if (!mergedHistMap.has(en.entryId)) {
      mergedHistMap.set(en.entryId, en);
      missingRemoteHist.push(en);
    }
  });

  cartItems = [...mergedCartMap.values()]
    .sort((a, b) => b.addedAtMs - a.addedAtMs)
    .slice(0, MAX_CART_ITEMS);
  historyEntries = [...mergedHistMap.values()]
    .sort((a, b) => b.downloadedAtMs - a.downloadedAtMs)
    .slice(0, MAX_HISTORY_ENTRIES);

  writeLocalJson(CART_STORAGE_KEY, cartItems);
  writeLocalJson(HISTORY_STORAGE_KEY, historyEntries);
  notifySubscribers();

  for (const item of missingRemoteCart.slice(0, 12)) {
    syncCartItemToRemote(uid, item).catch(() => {});
  }
  for (const entry of missingRemoteHist.slice(0, 12)) {
    syncHistoryEntryToRemote(uid, entry).catch(() => {});
  }
}

export async function addToCart(rawItem) {
  const item = normalizeCartPayload(rawItem);
  const existingIdx = cartItems.findIndex((c) => c.itemId === item.itemId);
  if (existingIdx >= 0) {
    cartItems.splice(existingIdx, 1, { ...cartItems[existingIdx], ...item });
  } else {
    cartItems.unshift(item);
    cartItems = cartItems.slice(0, MAX_CART_ITEMS);
  }
  writeLocalJson(CART_STORAGE_KEY, cartItems);
  notifySubscribers();
  if (activeUid) {
    await syncCartItemToRemote(activeUid, item).catch(() => {});
  }
  return item;
}

export async function removeFromCart(itemId) {
  const cleanId = sanitizeDocId(itemId);
  const before = cartItems.length;
  cartItems = cartItems.filter((c) => c.itemId !== cleanId);
  if (cartItems.length === before) return false;
  writeLocalJson(CART_STORAGE_KEY, cartItems);
  notifySubscribers();
  if (activeUid) {
    await deleteCartItemRemote(activeUid, cleanId).catch(() => {});
  }
  return true;
}

export async function toggleCartItem(rawItem) {
  const itemId = sanitizeDocId(rawItem?.itemId || rawItem?.id);
  if (isInCart(itemId)) {
    await removeFromCart(itemId);
    return { inCart: false };
  }
  await addToCart(rawItem);
  return { inCart: true };
}

export async function clearCart() {
  const toDelete = [...cartItems];
  cartItems = [];
  writeLocalJson(CART_STORAGE_KEY, cartItems);
  notifySubscribers();
  if (activeUid) {
    await Promise.all(toDelete.map((it) => deleteCartItemRemote(activeUid, it.itemId).catch(() => {})));
  }
}

export async function recordDownload(rawItem) {
  const entry = normalizeHistoryPayload({
    ...rawItem,
    entryId: `dlh-${sanitizeDocId(rawItem?.itemId || rawItem?.id, 'item')}-${Date.now().toString(36)}`,
    downloadedAtMs: Date.now(),
  });
  historyEntries.unshift(entry);
  historyEntries = historyEntries.slice(0, MAX_HISTORY_ENTRIES);
  writeLocalJson(HISTORY_STORAGE_KEY, historyEntries);
  notifySubscribers();
  if (activeUid) {
    await syncHistoryEntryToRemote(activeUid, entry).catch(() => {});
  }
  return entry;
}

export async function removeHistoryEntry(entryId) {
  const cleanId = sanitizeDocId(entryId);
  historyEntries = historyEntries.filter((e) => e.entryId !== cleanId);
  writeLocalJson(HISTORY_STORAGE_KEY, historyEntries);
  notifySubscribers();
  if (activeUid) {
    await deleteHistoryEntryRemote(activeUid, cleanId).catch(() => {});
  }
}

export async function clearHistory() {
  const toDelete = [...historyEntries];
  historyEntries = [];
  writeLocalJson(HISTORY_STORAGE_KEY, historyEntries);
  notifySubscribers();
  if (activeUid) {
    await Promise.all(toDelete.map((en) => deleteHistoryEntryRemote(activeUid, en.entryId).catch(() => {})));
  }
}

export function triggerSingleFileDownload(fileUrl, fileName = 'hi_kaleb-recurso') {
  const url = String(fileUrl || '').trim();
  if (!url) return;
  const isDirectFile =
    /\.(zip|rar|7z|ffx|aep|mogrt|pdf|wav|mp3|cube|prfpset)$/i.test(url) ||
    url.startsWith('/uploads/');
  if (isDirectFile) {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }
  if (/^https?:\/\//i.test(url)) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }
  if (typeof window.HiKalebRouter?.navigate === 'function') {
    window.HiKalebRouter.navigate(url);
  } else {
    location.href = url;
  }
}

onHiKalebAuth(({ user }) => {
  const nextUid = user?.uid || null;
  activeUid = nextUid;
  if (!nextUid) {
    syncedUid = null;
    hydrateInitialFromLocal();
    notifySubscribers();
    return;
  }
  if (syncedUid !== nextUid) {
    syncedUid = nextUid;
    loadAndMergeFromFirestore(nextUid).catch(() => {});
  }
});
