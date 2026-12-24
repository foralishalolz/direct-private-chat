import { request } from './api';
import type { Desk } from '@/lib/model';

type Config = {
  key: string | null;
  enabled: boolean;
  owner: string;
  fingerprint: string | null;
  preview?: Desk['pushPreview'];
};
export type PushState = Config & { repair: boolean; permission: NotificationPermission };
export function supportsPush() {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}
const marker = 'bc-push-account';
function optedIn(owner: string) {
  try {
    return localStorage.getItem(marker) === owner;
  } catch {
    return false;
  }
}
function remember(owner: string, on: boolean) {
  try {
    if (on) localStorage.setItem(marker, owner);
    else if (optedIn(owner)) localStorage.removeItem(marker);
  } catch {}
}
async function bounded<T>(task: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(Error('Device registration timed out. Check your connection and retry.')),
          13000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
function bytes(key: string) {
  const raw = key.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(raw.padEnd(Math.ceil(raw.length / 4) * 4, '=')), (s) => s.charCodeAt(0));
}
function matches(sub: PushSubscription, key: string) {
  const prev = sub.options?.applicationServerKey;
  if (!prev) return true;
  const current = bytes(key);
  return prev.byteLength === current.length && new Uint8Array(prev).every((n, i) => n === current[i]);
}
async function fingerprint(sub: PushSubscription) {
  const data = new TextEncoder().encode(sub.endpoint + '|' + sub.toJSON().keys?.p256dh);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
}
async function inspect(owner: string, mode: 'check' | 'repair' | 'enable' | 'disable'): Promise<PushState> {
  const cfg = await request<Config>('push');
  if (cfg.owner !== owner) throw Error('Account changed. Reopen the app.');
  const permission = Notification.permission;
  const wanted = cfg.enabled || optedIn(owner);
  const state = { ...cfg, permission, enabled: false, repair: wanted };
  if (mode === 'disable') {
    await request('push', { op: 'off', owner });
    remember(owner, false);
    const reg = await navigator.serviceWorker.getRegistration();
    await reg?.pushManager
      .getSubscription()
      .then((sub) => sub?.unsubscribe())
      .catch(() => {});
    for (const n of (await reg?.getNotifications().catch(() => [])) || []) if (n.data?.account === owner) n.close();
    return { ...state, repair: false };
  }
  if (!cfg.key || permission !== 'granted' || (!wanted && mode !== 'enable')) return state;
  const reg = await bounded(navigator.serviceWorker.ready);
  let sub = await bounded(reg.pushManager.getSubscription());
  const compatible = sub && matches(sub, cfg.key);
  if (sub && compatible && cfg.enabled && cfg.fingerprint === (await fingerprint(sub))) {
    remember(owner, true);
    return { ...state, enabled: true, repair: false };
  }
  if (mode === 'check') return state;
  if (sub && !compatible) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await bounded(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(cfg.key) }));
  await request('push', { op: 'on', owner, subscription: sub.toJSON() });
  remember(owner, true);
  return { ...state, enabled: true, repair: false };
}

// Serialize foreground repair and user changes so a slow repair cannot undo a deliberate disable.
let tail = Promise.resolve();
export function devicePush(owner: string, mode: 'check' | 'repair' | 'enable' | 'disable' = 'check') {
  const next = tail.then(() => inspect(owner, mode));
  tail = next.then(
    () => {},
    () => {},
  );
  return next;
}
export function clearPushAlerts(owner: string) {
  if (!owner || !navigator.serviceWorker) return;
  void navigator.serviceWorker
    .getRegistration()
    .then(async (reg) => {
      for (const n of (await reg?.getNotifications()) || []) if (n.data?.account === owner) n.close();
    })
    .catch(() => {});
}
export function watchPush(owner: string) {
  let last = 0;
  function check() {
    if (!supportsPush() || document.hidden || !navigator.onLine || Notification.permission !== 'granted') return;
    if (Date.now() - last < 60000) return;
    last = Date.now();
    void devicePush(owner, 'repair').catch(() => {
      last = 0;
    });
  }
  check();
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', check);
  return () => {
    window.removeEventListener('online', check);
    document.removeEventListener('visibilitychange', check);
  };
}
