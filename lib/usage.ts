import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import { visitId } from "./accessLog";

/**
 * Anonymous feature timing. Only a feature name and a number of seconds leave
 * the device — never a word of what was read, written or watched.
 */
type Live = { count: number; since: number };

const endpoint = SUPABASE_URL + "/functions/v1/access-log";
const live = new Map<string, Live>();
const spent: Record<string, number> = {};
let token = "";
let timer: ReturnType<typeof setInterval> | null = null;
let bound = false;

function collect() {
  const now = Date.now();
  for (const [name, entry] of live) {
    const seconds = Math.floor((now - entry.since) / 1000);
    if (seconds > 0) { spent[name] = (spent[name] ?? 0) + seconds; entry.since = now; }
  }
}

async function send(keepalive = false) {
  collect();
  const batch: Record<string, number> = {};
  let total = 0;
  for (const [name, seconds] of Object.entries(spent)) {
    if (seconds <= 0) continue;
    batch[name] = Math.min(3600, seconds);
    total += seconds;
    delete spent[name];
  }
  if (!token || total <= 0) return;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + token },
      body: JSON.stringify({ action: "usage", sessionId: visitId(), features: batch }),
      cache: "no-store",
      keepalive,
    });
    if (!response.ok) Object.assign(spent, batch);
  } catch {
    for (const [name, seconds] of Object.entries(batch)) spent[name] = (spent[name] ?? 0) + seconds;
  }
}

/** Remember the signed-in token so timings can be flushed. */
export function setUsageToken(next: string) {
  token = next;
  if (!next) {
    if (timer) { clearInterval(timer); timer = null; }
    for (const key of Object.keys(spent)) delete spent[key];
    live.clear();
    return;
  }
  if (timer) return;
  timer = setInterval(() => { if (document.visibilityState === "visible") void send(); }, 30000);
  if (bound) return;
  bound = true;
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void send(true); });
  window.addEventListener("pagehide", () => { void send(true); });
}

/** Count time inside a feature. Returns a function that stops the clock. */
export function beginFeature(name: string) {
  const entry = live.get(name) ?? { count: 0, since: Date.now() };
  entry.count += 1;
  live.set(name, entry);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const current = live.get(name);
    if (!current) return;
    current.count -= 1;
    if (current.count > 0) return;
    const seconds = Math.floor((Date.now() - current.since) / 1000);
    if (seconds > 0) spent[name] = (spent[name] ?? 0) + seconds;
    live.delete(name);
  };
}

/** Flush immediately (used when a session ends). */
export function flushUsage() {
  return send(true);
}
