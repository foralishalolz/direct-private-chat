import { and, eq, gt, sql } from 'drizzle-orm';
import { sendNotification } from 'web-push';
import { db } from '@/db';
import { accounts, conversations, sessions, subscriptions } from '@/db/schema';
import { folderFor, type AlertKind } from '@/lib/model';
import type { GameKey } from '@/lib/match';
import { lock, limit } from './access';

type Device = typeof subscriptions.$inferSelect;
type Event = {
  category: AlertKind;
  from: string;
  game?: GameKey;
  call?: string;
  kind?: 'turn' | 'invite' | 'together' | 'ring' | 'message' | 'test';
};
export function pushConfig() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}
export function trustedPushOrigin(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) return false;
    return (
      [
        'fcm.googleapis.com',
        'updates.push.services.mozilla.com',
        'push.apple.com',
        'web.push.apple.com',
        'push.services.mozilla.com',
      ].includes(url.hostname) ||
      url.hostname.endsWith('.notify.windows.com') ||
      url.hostname.endsWith('.push.apple.com')
    );
  } catch {
    return false;
  }
}
// No contact names, message text, media or personal settings on the lock screen.
export async function dispatch(device: Device, event: Event) {
  const keys = pushConfig();
  if (!keys || !trustedPushOrigin(device.endpoint)) return false;
  const incoming = event.category === 'Calls';
  try {
    await sendNotification(
      { endpoint: device.endpoint, keys: { auth: device.auth, p256dh: device.publicKey } },
      JSON.stringify({ ...event, account: device.owner, at: Date.now() }),
      {
        vapidDetails: keys,
        TTL: incoming ? 35 : 3600,
        urgency: incoming ? 'high' : 'normal',
        timeout: 5500,
      },
    );
    return true;
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 410 || status === 404) await db.delete(subscriptions).where(eq(subscriptions.id, device.id));
    return false;
  }
}
export async function notifyDevices(owner: string, event: Event) {
  if (!pushConfig()) return;
  if (event.kind === 'message' || event.kind === 'together') {
    const open = await db.execute(
      sql`select 1 from bkcho.call_signals where "to"=${owner} and "from"=${owner} and at>${Date.now() - 25000} and case when type='view' then data::jsonb->>'peer'=${event.from} else false end limit 1`,
    );
    if (open.rowCount) return;
  }
  const devices = await db
    .select({ device: subscriptions })
    .from(subscriptions)
    .innerJoin(
      sessions,
      and(eq(sessions.hash, subscriptions.device), eq(sessions.account, owner), gt(sessions.expires, Date.now())),
    )
    .where(eq(subscriptions.owner, owner))
    .limit(10);
  if (!devices.length) return;
  const [person] = await db.select().from(accounts).where(eq(accounts.id, owner));
  if (!person || lock(person) || person.blocked.includes(event.from) || person.desk.notices?.[event.category] === false)
    return;
  if (event.category === 'Calls' && limit(person)?.scopes.includes('Calls')) return;
  if (event.category === 'Games' && limit(person)?.scopes.includes('Messages')) return;
  const pref = person.desk.prefs[event.from];
  if (pref?.muted || (pref?.folder && pref.folder !== 'Messages')) return;
  if (event.kind === 'message' || event.kind === 'together') {
    const [a, b] = [owner, event.from].sort();
    const [chat] = await db
      .select({
        room: conversations.room,
        friend: sql<boolean>`exists(select from bkcho.edges where person=${owner} and friend=${event.from})`,
      })
      .from(conversations)
      .where(and(eq(conversations.a, a), eq(conversations.b, b)));
    if (
      chat &&
      (folderFor(pref, chat.room, owner, chat.friend) !== 'Messages' ||
        (event.kind === 'message' &&
          (chat.room.reads[owner] || 0) >= (chat.room.letters.findLast((m) => m.by === event.from)?.at ?? Infinity)))
    )
      return;
  }
  await Promise.allSettled(devices.map((d) => dispatch(d.device, event)));
}
