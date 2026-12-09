"use client";

export const LOCAL_STORE_DB_NAME = "ooxoo_canvas_studio_v1";
export const LOCAL_STORE_DB_VERSION = 1;

export const LOCAL_STORE_NAMES = {
  projects: "projects",
  snapshots: "snapshots",
  mediaBlobs: "media_blobs",
  settings: "settings",
  drafts: "drafts",
} as const;

export type LocalStoreName =
  (typeof LOCAL_STORE_NAMES)[keyof typeof LOCAL_STORE_NAMES];

let openDbPromise: Promise<IDBDatabase> | null = null;

export function isIndexedDbAvailable() {
  return (
    typeof window !== "undefined" &&
    typeof window.indexedDB !== "undefined" &&
    window.indexedDB !== null
  );
}

export function openLocalStoreDb(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(
      new Error("IndexedDB is not available in this environment.")
    );
  }

  if (openDbPromise) {
    return openDbPromise;
  }

  openDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(
      LOCAL_STORE_DB_NAME,
      LOCAL_STORE_DB_VERSION
    );

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(LOCAL_STORE_NAMES.projects)) {
        const projectsStore = db.createObjectStore(LOCAL_STORE_NAMES.projects, {
          keyPath: "id",
        });
        projectsStore.createIndex("updatedAt", "updatedAt", { unique: false });
      }

      if (!db.objectStoreNames.contains(LOCAL_STORE_NAMES.snapshots)) {
        db.createObjectStore(LOCAL_STORE_NAMES.snapshots, {
          keyPath: "projectId",
        });
      }

      if (!db.objectStoreNames.contains(LOCAL_STORE_NAMES.mediaBlobs)) {
        const mediaStore = db.createObjectStore(LOCAL_STORE_NAMES.mediaBlobs, {
          keyPath: "id",
        });
        mediaStore.createIndex("createdAt", "createdAt", { unique: false });
        mediaStore.createIndex("source", "source", { unique: false });
      }

      if (!db.objectStoreNames.contains(LOCAL_STORE_NAMES.settings)) {
        db.createObjectStore(LOCAL_STORE_NAMES.settings, {
          keyPath: "key",
        });
      }

      if (!db.objectStoreNames.contains(LOCAL_STORE_NAMES.drafts)) {
        db.createObjectStore(LOCAL_STORE_NAMES.drafts, {
          keyPath: "key",
        });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        openDbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      openDbPromise = null;
      reject(
        request.error ?? new Error("Failed to open local IndexedDB database.")
      );
    };

    request.onblocked = () => {
      openDbPromise = null;
      reject(
        new Error("Local IndexedDB database upgrade was blocked by another tab.")
      );
    };
  });

  return openDbPromise;
}

export function resetLocalStoreDbConnectionForTests() {
  openDbPromise = null;
}

function wrapRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

export async function idbGet<T>(
  storeName: LocalStoreName,
  key: IDBValidKey
): Promise<T | null> {
  const db = await openLocalStoreDb();
  const tx = db.transaction(storeName, "readonly");
  const result = await wrapRequest(tx.objectStore(storeName).get(key));
  return (result as T | undefined) ?? null;
}

export async function idbGetAll<T>(storeName: LocalStoreName): Promise<T[]> {
  const db = await openLocalStoreDb();
  const tx = db.transaction(storeName, "readonly");
  const result = await wrapRequest(tx.objectStore(storeName).getAll());
  return (result as T[]) ?? [];
}

export async function idbPut<T>(
  storeName: LocalStoreName,
  value: T
): Promise<void> {
  const db = await openLocalStoreDb();
  const tx = db.transaction(storeName, "readwrite");
  tx.objectStore(storeName).put(value);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error(`Failed to write to ${storeName}.`));
    tx.onabort = () =>
      reject(tx.error ?? new Error(`Transaction aborted for ${storeName}.`));
  });
}

export async function idbDelete(
  storeName: LocalStoreName,
  key: IDBValidKey
): Promise<void> {
  const db = await openLocalStoreDb();
  const tx = db.transaction(storeName, "readwrite");
  tx.objectStore(storeName).delete(key);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error(`Failed to delete from ${storeName}.`));
    tx.onabort = () =>
      reject(tx.error ?? new Error(`Transaction aborted for ${storeName}.`));
  });
}

export async function idbRunTransaction<T>(
  storeNames: LocalStoreName[],
  mode: IDBTransactionMode,
  executor: (tx: IDBTransaction) => Promise<T> | T
): Promise<T> {
  const db = await openLocalStoreDb();
  const tx = db.transaction(storeNames, mode);
  const result = await executor(tx);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("IndexedDB transaction failed."));
    tx.onabort = () =>
      reject(tx.error ?? new Error("IndexedDB transaction aborted."));
  });
  return result;
}
