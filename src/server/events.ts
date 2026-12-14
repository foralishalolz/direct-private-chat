import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import type { Notification, PoolClient } from 'pg';
import { db } from '@/db';
import type { StreamEvent } from '@/lib/model';

// One LISTEN connection per app process, never a pooled connection per browser.
// A room snapshot remains authoritative if a worker or the stream is restarted.
type Client = { send: (data: StreamEvent) => void; close: () => void };
type Hub = {
  clients: Map<string, Set<Client>>;
  pending?: Promise<void>;
  db?: PoolClient;
  idle?: ReturnType<typeof setTimeout>;
};
const root = globalThis as typeof globalThis & { bitchatHub?: Hub };
const hub: Hub = (root.bitchatHub ??= { clients: new Map() });
function deliver(m: Notification) {
  if (m.channel !== 'bitchat_events' || !m.payload) return;
  try {
    const { to, event } = JSON.parse(m.payload) as { to: string; event: StreamEvent };
    hub.clients.get(to)?.forEach((c) => c.send(event));
  } catch {
    /* A damaged transient frame must not take down other listeners. */
  }
}
async function listen() {
  if (hub.db) return;
  const client = await db.$client.connect();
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
  } catch (e) {
    reset();
    throw e;
  }
}
export async function subscribe(id: string, client: Client) {
  if (hub.idle) clearTimeout(hub.idle);
  if (!hub.pending)
    hub.pending = listen().finally(() => {
      hub.pending = undefined;
    });
  await hub.pending;
  const bucket = hub.clients.get(id) ?? new Set<Client>();
  hub.clients.set(id, bucket);
  bucket.add(client);
  return () => {
    bucket.delete(client);
    if (bucket.size === 0) hub.clients.delete(id);
    if (!hub.clients.size) {
      hub.idle = setTimeout(() => {
        if (hub.clients.size || !hub.db) return;
        const c = hub.db;
        hub.db = undefined;
        c.removeListener('notification', deliver);
        c.release(true);
      }, 25000);
    }
  };
}
export async function emit(to: string, event: StreamEvent) {
  const payload = JSON.stringify({ to, event });
  if (Buffer.byteLength(payload) > 7500) return;
  await db.execute(sql`select pg_notify('bitchat_events', ${payload})`);
}
export const refresh = (to: string, by: string) => emit(to, { type: 'refresh', by }).catch(() => undefined);
