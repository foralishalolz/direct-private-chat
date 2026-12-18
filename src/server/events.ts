import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import type { Notification, PoolClient } from 'pg';
import { db, listener } from '@/db';
import type { StreamEvent } from '@/lib/model';

// One LISTEN connection per app process, never a pooled connection per browser.
// A room snapshot remains authoritative if a worker or the stream is restarted.
type Client = { send: (data: StreamEvent) => void; close: () => void };
type Hub = {
  clients: Map<string, Set<Client>>;
  pending?: Promise<void>;
  db?: PoolClient;
  waiters?: number;
  idle?: ReturnType<typeof setTimeout>;
};
const root = globalThis as typeof globalThis & { bitchatHub?: Hub };
const hub: Hub = (root.bitchatHub ??= { clients: new Map() });
const parts = new Map<string, string[]>();
function deliver(m: Notification) {
  if (m.channel !== 'bitchat_events' || !m.payload) return;
  try {
    let { to, event } = JSON.parse(m.payload) as {
      to: string;
      event: StreamEvent | { type: 'fragment'; i: number; n: number; data: string; id: string };
    };
    if (!hub.clients.has(to)) return;
    if (event.type === 'fragment') {
      if (event.n > 10 || event.i < 0 || event.i >= event.n) return;
      const key = to + event.id;
      if (parts.size >= 256) parts.clear();
      const chunks = parts.get(key) ?? [];
      if (event.i !== chunks.length) {
        parts.delete(key);
        return;
      }
      chunks.push(event.data);
      if (chunks.length !== event.n) {
        parts.set(key, chunks);
        return;
      }
      parts.delete(key);
      const full = JSON.parse(Buffer.from(chunks.join(''), 'base64').toString()) as { to: string; event: StreamEvent };
      if (full.to !== to || full.event.type !== 'message') return;
      event = full.event;
    }
    const complete = event;
    hub.clients.get(to)?.forEach((c) => c.send(complete));
  } catch {
    /* A damaged transient frame must not take down other listeners. */
  }
}
async function listen() {
  if (hub.db) return;
  const client = await listener.connect();
  function reset() {
    if (hub.db !== client) return;
    hub.db = undefined;
    client.removeListener('notification', deliver);
    client.release(true);
    hub.clients.forEach((set) => set.forEach((c) => c.close()));
  }
  client.on('error', reset);
  client.on('end', reset);
  client.on('notification', deliver);
  hub.db = client;
  try {
    await drizzle(client).execute(sql`listen bitchat_events`);
    if (hub.db !== client) throw Error('Listener disconnected during setup');
  } catch (e) {
    reset();
    throw e;
  }
}
function releaseWhenIdle() {
  clearTimeout(hub.idle);
  // A new subscription may be between LISTEN and registration. Never release
  // the shared listener underneath it; retain briefly across SSE reconnects.
  if (hub.clients.size || hub.waiters || !hub.db) return;
  hub.idle = setTimeout(() => {
    if (hub.clients.size || hub.waiters || !hub.db) return;
    const c = hub.db;
    hub.db = undefined;
    c.removeListener('notification', deliver);
    c.release(true);
  }, 1800);
}
export async function subscribe(id: string, client: Client) {
  clearTimeout(hub.idle);
  hub.waiters = (hub.waiters || 0) + 1;
  try {
    if (!hub.pending)
      hub.pending = listen().finally(() => {
        hub.pending = undefined;
      });
    await hub.pending;
    if (!hub.db) throw Error('Listener unavailable');
    const bucket = hub.clients.get(id) ?? new Set<Client>();
    hub.clients.set(id, bucket);
    bucket.add(client);
    return () => {
      bucket.delete(client);
      if (!bucket.size && hub.clients.get(id) === bucket) hub.clients.delete(id);
      releaseWhenIdle();
    };
  } finally {
    hub.waiters = Math.max(0, (hub.waiters || 1) - 1);
    releaseWhenIdle();
  }
}
export async function emit(to: string, event: StreamEvent) {
  const payload = JSON.stringify({ to, event });
  if (Buffer.byteLength(payload) > 7500) return;
  await db.execute(sql`select pg_notify('bitchat_events', ${payload})`);
}
export const refresh = (to: string, by: string) => emit(to, { type: 'refresh', by }).catch(() => undefined);
