// Account-scoped durable chat media. View-once, profile and disappearing
// content bypass both tiers. A thumbnail and viewer share one in-flight read.
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('bitchat-pictures', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close();
        connection = undefined;
      };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    connection = undefined;
    throw e;
  }));
}
async function op<T>(action: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode = 'readonly') {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('files', mode);
    const r = action(tx.objectStore('files'));
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () => reject(tx.error);
  });
}
const hot = new Map<string, Blob>(),
  pending = new Map<string, Promise<Blob>>();
const seen = new Map<string, number>();
let size = 0;
const maxBytes = 32 * 1024 * 1024;
function takeOut(key: string) {
  size -= hot.get(key)?.size || 0;
  hot.delete(key);
}
function keep(key: string, file: Blob) {
  takeOut(key);
  hot.set(key, file);
  size += file.size;
  while (size > maxBytes || hot.size > 64) takeOut(hot.keys().next().value!);
}
function skip(key: string) {
  seen.delete(key);
  seen.set(key, Date.now());
  if (seen.size > 5000) seen.delete(seen.keys().next().value!);
}
function drop(key: string) {
  takeOut(key);
  pending.delete(key);
  skip(key);
}
export async function forget(account: string, url: string) {
  const key = account + ':' + url;
  drop(key);
  await op((s) => s.delete(key), 'readwrite').catch(() => {});
}
export async function clearPictures(account: string) {
  const prefix = account + ':';
  queued = queued.filter((item) => item.account !== account);
  for (const key of [...hot.keys(), ...pending.keys()]) if (key.startsWith(prefix)) drop(key);
  await op((s) => s.delete(IDBKeyRange.bound(prefix, prefix + '\uffff')), 'readwrite');
}
async function download(url: string) {
  const r = await fetch(url, { cache: 'no-store', headers: { 'X-Bitchat-Media': 'regular' } });
  if (!r.ok || !/^(image|audio|video)\//.test(r.headers.get('content-type') || '')) throw Error('Media unavailable');
  return r.blob();
}
export async function cachedFile(account: string, url: string): Promise<Blob | undefined> {
  const key = account + ':' + url;
  const found = hot.get(key);
  if (found) return found;
  const copy = await op((s) => s.get(key)).catch(() => undefined);
  if (copy instanceof Blob) {
    keep(key, copy);
    return copy;
  }
}
export function localFile(account: string, url: string, cache = true): Promise<Blob> {
  if (!cache || !account || !url.startsWith('/api/media/')) return download(url);
  const key = account + ':' + url;
  const ready = hot.get(key);
  if (ready) {
    keep(key, ready);
    return Promise.resolve(ready);
  }
  const loading = pending.get(key);
  if (loading) return loading;
  let job!: Promise<Blob>;
  job = (async () => {
    const copy = await op((s) => s.get(key)).catch(() => undefined);
    const file: Blob = copy instanceof Blob ? copy : await download(url);
    if (pending.get(key) === job) {
      keep(key, file);
      skip(key);
      // Do not wait for quota checks or disk writes on the display path.
      if (!(copy instanceof Blob)) void op((s) => s.put(file, key), 'readwrite').catch(() => {});
    }
    return file;
  })().finally(() => {
    if (pending.get(key) === job) pending.delete(key);
  });
  pending.set(key, job);
  return job;
}

// Work newest first with at most two background reads. Visible pictures can
// always go straight to localFile without waiting in this queue.
let running = 0;
let queued: { account: string; url: string }[] = [];
function pump() {
  while (running < 2 && queued.length) {
    const { account, url } = queued.shift()!,
      key = account + ':' + url;
    if (seen.has(key) || pending.has(key)) continue;
    running++;
    void localFile(account, url)
      .catch(() => {
        skip(key);
        setTimeout(() => seen.delete(key), 60000);
      })
      .finally(() => {
        running--;
        pump();
      });
  }
}
export function warmMedia(account: string, urls: string[]) {
  queued = urls.map((url) => ({ account, url }));
  pump();
}
