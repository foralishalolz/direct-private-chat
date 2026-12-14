let connection: Promise<IDBDatabase> | undefined;
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('bitchat-pictures', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
async function op<T>(action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    const r = action(tx.objectStore('files'));
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () => reject(tx.error);
  });
}
export async function forget(account: string, url: string) {
  await op((store) => store.delete(account + ':' + url)).catch(() => {});
}
export async function clearPictures(account: string) {
  const prefix = account + ':';
  await op((store) => store.delete(IDBKeyRange.bound(prefix, prefix + '\uffff')));
}
export async function localFile(account: string, url: string, cache = true) {
  const key = account + ':' + url;
  const local = cache && (await op((s) => s.get(key)).catch(() => undefined));
  if (local instanceof Blob) return local;
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok || !r.headers.get('content-type')?.startsWith('image/')) throw Error('Photo unavailable');
  const file = await r.blob();
  if (cache && file.size < 5000000 && url.startsWith('/api/')) {
    try {
      const { usage = 0, quota = Infinity } = (await navigator.storage?.estimate()) || {};
      if (usage + file.size < quota * 0.8) await op((s) => s.put(file, key));
    } catch {
      /* Private browsing and full disks must still allow viewing. */
    }
  }
  return file;
}
