import { useSyncExternalStore } from 'react';

// Extra Unicode expressions that don't have a painted tile. Reuse the
// pastel eyes and mouths, with details to tell similar faces apart.
export const pastel: Record<string, [number, number, number, string?]> = {
  '☺': [0, 4, 1],
  '🤑': [11, 13, 4, '💵'],
  '🫢': [3, 8, 1, '❕'],
  '🫡': [7, 4, 7, '🫱'],
  '🤐': [7, 6, 7, '🔒'],
  '😑': [8, 6, 5],
  '😶': [7, -1, 7],
  '🫥': [8, -1, 3],
  '😶‍🌫': [7, -1, 3, '☁️'],
  '😮‍💨': [8, 8, 2, '💨'],
  '🤥': [14, 6, 5, '🪵'],
  '🫨': [3, 8, 2, '💫'],
  '🙂‍↔': [8, 4, 3, '↔️'],
  '🙂‍↕': [0, 4, 4, '↕️'],
  '😪': [10, 1, 2],
  '😷': [7, 2, 7],
  '🤒': [8, 10, 1],
  '🤕': [12, 7, 5, '🩹'],
  '🤢': [1, 7, 4],
  '🤮': [1, 8, 4, '💦'],
  '🤧': [1, 7, 5, '💨'],
  '🥶': [3, 12, 2, '❄️'],
  '😵': [8, 8, 3, '💫'],
  '🤠': [7, 12, 0, '👒'],
  '🥸': [4, 6, 5, '👃'],
  '😕': [13, 7, 5],
  '🫤': [14, 6, 7],
  '🙁': [7, 7, 5],
  '☹': [3, 7, 0],
  '😯': [7, 8, 7],
  '😲': [3, 8, 0],
  '😦': [8, 8, 7],
  '😧': [12, 8, 0],
  '😨': [7, 8, 2],
  '😰': [2, 8, 2],
  '😥': [12, 7, 5],
  '😖': [1, 5, 0],
  '😣': [1, 7, 1],
  '😓': [8, 7, 2, '💧'],
  '😩': [8, 8, 5],
  '😫': [1, 8, 1],
  '🥱': [10, 8, 3],
  '😠': [6, 5, 6],
  '🤬': [6, 8, 6, '💢'],
  '👿': [6, 5, 3],
  '🫩': [8, 6, 3],
  '🫪': [3, 6, 1],
  '🫯': [6, 6, 5],
};
const cache = new Map<string, { ready: boolean; listeners: Set<() => void> }>();
function subscribe(url: string, cb: () => void) {
  let entry = cache.get(url);
  if (!entry) {
    const state = { ready: false, listeners: new Set<() => void>() };
    entry = state;
    cache.set(url, state);
    const img = new Image();
    const load = () => {
      img.src = url;
    };
    let attempts = 0;
    img.onload = () => {
      state.ready = true;
      window.removeEventListener('online', load);
      for (const listener of state.listeners) listener();
      state.listeners.clear();
    };
    img.onerror = () => {
      if (attempts++ < 2) setTimeout(load, 600 * attempts);
      else window.addEventListener('online', load);
    };
    load();
  }
  if (!entry.ready) entry.listeners.add(cb);
  return () => {
    entry.listeners.delete(cb);
  };
}
const fallback = () => false;
export function useFaceArt(files: string) {
  const urls = files ? files.split(' ') : [];
  return useSyncExternalStore(
    (cb) => {
      const cleanups = urls.map((url) => subscribe(url, cb));
      return () => cleanups.forEach((cleanup) => cleanup());
    },
    () => urls.every((url) => cache.get(url)?.ready),
    fallback,
  );
}
