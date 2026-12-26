// Clips are stored in IndexedDB, the browser's on-device database (it also works
// inside the iPhone app). If storage is refused, they stay in memory until reload.

const memory = new Map<string, Blob>();
const urls = new Map<string, string>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('topout', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('clips');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('clips', mode);
    const request = op(tx.objectStore('clips'));
    tx.oncomplete = () => resolve(request.result as T);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveVideo(capture: { uri: string; blob?: Blob }): Promise<string> {
  const blob = capture.blob ?? (await (await fetch(capture.uri)).blob());
  const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  memory.set(name, blob);
  try {
    await run('readwrite', (s) => s.put(blob, name));
  } catch {
    // storage blocked or full: the in-memory copy still works this visit
  }
  return name;
}

export async function getVideoUri(name: string): Promise<string | null> {
  const cached = urls.get(name);
  if (cached) return cached;
  let blob = memory.get(name);
  if (!blob) {
    try {
      blob = await run<Blob | undefined>('readonly', (s) => s.get(name));
    } catch {
      return null;
    }
  }
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urls.set(name, url);
  return url;
}

export async function deleteVideo(name: string): Promise<void> {
  memory.delete(name);
  const url = urls.get(name);
  if (url) URL.revokeObjectURL(url);
  urls.delete(name);
  try {
    await run('readwrite', (s) => s.delete(name));
  } catch {
    // nothing to clean up if storage was never available
  }
}
