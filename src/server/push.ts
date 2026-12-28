import { and, eq, gt, sql } from 'drizzle-orm';
import { createECDH } from 'node:crypto';
import { sendNotification } from 'web-push';
import { pushDetails } from '@/lib/notification';
import { db, pool } from '@/db';
import { accounts, callRecords, conversations, sessions, subscriptions } from '@/db/schema';
import { folderFor, type Desk, type Letter, type Room, type AlertKind } from '@/lib/model';
import type { GameKey } from '@/lib/match';
import { lock, limit } from './access';

type Device = typeof subscriptions.$inferSelect;
type Event = {
  category: AlertKind;
  from: string;
  game?: GameKey;
  call?: string;
  group?: string;
  messageId?: string;
  kind: 'missed' | 'turn' | 'invite' | 'together' | 'ring' | 'message' | 'test';
};
let validated: { publicKey: string; privateKey: string; subject: string } | undefined;
export function pushConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim(),
    privateKey = process.env.VAPID_PRIVATE_KEY?.trim(),
    subject = process.env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  if (validated?.publicKey === publicKey && validated.privateKey === privateKey && validated.subject === subject)
    return validated;
  try {
    if (!['mailto:', 'https:'].includes(new URL(subject).protocol)) return null;
    const pair = createECDH('prime256v1');
    pair.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    if (!pair.getPublicKey().equals(Buffer.from(publicKey, 'base64url'))) return null;
    validated = { publicKey, privateKey, subject };
    return validated;
  } catch {
    return null;
  }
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
type Details = ReturnType<typeof pushDetails>;
export async function dispatch(device: Device, event: Event, details?: Details, at = Date.now()) {
  const keys = pushConfig();
  if (!keys || !trustedPushOrigin(device.endpoint)) return false;
  const incoming = event.kind === 'ring';
  const packet = JSON.stringify({ ...event, ...details, account: device.owner, at });
  for (let attempt = 0; attempt < 2; attempt++) {
    const ttl = incoming ? 35 - Math.floor((Date.now() - at) / 1000) : 3600;
    if (ttl <= 0) return false;
    try {
      await sendNotification(
        { endpoint: device.endpoint, keys: { auth: device.auth, p256dh: device.publicKey } },
        packet,
        {
          vapidDetails: keys,
          TTL: ttl,
          urgency: event.category === 'Calls' || event.category === 'Messages' ? 'high' : 'normal',
          // A queued missed alert replaces its undelivered ring on push services that support Topic.
          topic: event.call?.replaceAll('-', ''),
          timeout: 5000,
        },
      );
      return true;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 410 || status === 404) {
        await db
          .delete(subscriptions)
          .where(and(eq(subscriptions.id, device.id), eq(subscriptions.created, device.created)));
        return false;
      }
      if (attempt || (status && status < 500)) {
        console.warn('Push provider rejected delivery', event.kind, status ?? 'network');
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  return false;
}

export async function notifyDevices(owner: string, event: Event) {
  if (!pushConfig() || owner === event.from) return;
  // The worker on each device checks the actual foreground view. A stale tab cannot mute other phones.
  const devices = await db
    .select({ device: subscriptions })
    .from(subscriptions)
    .innerJoin(
      sessions,
      and(eq(sessions.hash, subscriptions.device), eq(sessions.account, owner), gt(sessions.expires, Date.now())),
    )
    .where(eq(subscriptions.owner, owner));
  if (!devices.length) return;
  const pair = await db
    .select()
    .from(accounts)
    .where(sql`${accounts.id} in (${owner},${event.from})`);
  const person = pair.find((p) => p.id === owner),
    sender = pair.find((p) => p.id === event.from);
  if (
    !person ||
    !sender ||
    lock(sender) ||
    lock(person) ||
    sender.blocked.includes(owner) ||
    person.blocked.includes(event.from) ||
    person.desk.notices?.[event.category] === false
  )
    return;
  if (event.category === 'Calls' && limit(person)?.scopes.includes('Calls')) return;
  if (event.category === 'Games' && limit(person)?.scopes.includes('Messages')) return;
  const pref = person.desk.prefs[event.from];
  if (pref?.muted || (pref?.folder && pref.folder !== 'Messages')) return;
  let message: Letter | undefined,
    at = Date.now();
  if (event.kind === 'message' || event.kind === 'together') {
    const [a, b] = [owner, event.from].sort();
    const [chat] = await db
      .select({
        // Only read the triggering message and routing metadata, never the full thread.
        room: sql<Room>`jsonb_build_object(
          'reads', room->'reads', 'cleared',room->'cleared','history',room->'history',
          'consent',room->'consent','bond',jsonb_build_object('active',room->'bond'->'active'),
          'established', room->'letters' @> jsonb_build_array(jsonb_build_object('by',${owner}::text)),
          'letters', coalesce((select jsonb_agg(item) from (
            select item,pos,count(*) over() as last_pos
            from jsonb_array_elements(room->'letters') with ordinality as entries(item,pos)) messages
            where item->>'id'=${event.messageId || ''} or pos=last_pos),'[]'::jsonb)
        )`,
        friend: sql<boolean>`exists(select from bkcho.edges where person=${owner} and friend=${event.from})`,
      })
      .from(conversations)
      .where(and(eq(conversations.a, a), eq(conversations.b, b)));
    if (!chat || folderFor(pref, chat.room, owner, chat.friend) !== 'Messages') return;
    if (event.messageId) {
      message = chat.room.letters.findLast((m) => m.id === event.messageId && m.by === event.from);
      if (
        !message ||
        message.at <= Math.max(chat.room.reads[owner] || 0, chat.room.cleared?.[owner] || 0, pref?.cleared || 0) ||
        person.desk.hidden?.[event.from]?.includes(message.id)
      )
        return;
      at = message.at;
      if (event.kind === 'together') message = undefined;
    }
  }
  if (event.category === 'Calls') {
    if (!event.call) return;
    const [call] = await db.select().from(callRecords).where(eq(callRecords.id, event.call));
    if (
      !call ||
      call.recipient !== owner ||
      call.caller !== event.from ||
      call.status !== (event.kind === 'ring' ? 'Ringing' : 'Missed')
    )
      return;
    at = call.ended || call.started;
  }
  const name = (typeof pref?.nickname === 'string' && pref.nickname) || sender.name;
  const details = pushDetails(person.desk, event.kind, name, message);
  await Promise.allSettled(devices.map((d) => dispatch(d.device, event, details, at)));
}

export async function notifyGroup(group: string, messageId: string, from: string) {
  if (!pushConfig()) return;
  const { rows } = await pool.query<Device & { prefs: Desk; name: string; title: string; body: string; sent: number }>(
    `select d.id,d.endpoint,d.device,d.auth,d.owner,d."publicKey",d.created,d.last_test as "lastTest",
      jsonb_build_object('pushPreview',r.desk->'pushPreview','sounds',r.desk->'sounds','vibration',r.desk->'vibration') prefs,
      s.name,g.title,t.body,t.sent::float8
    from bkcho.chat_posts t join bkcho.chat_groups g on g.id=t.gid
    join bkcho.chat_members m on m.gid=t.gid and m.role!='invited' and not m.muted and m.seen<t.sent
    join bkcho.accounts s on s.id=t.author join bkcho.accounts r on r.id=m.person
    join bkcho.web_push_devices d on d.owner=r.id
    join bkcho.app_sessions sess on sess.hash=d.device and sess.account=d.owner and sess.expires>$4
    where t.gid=$1 and t.id=$2 and t.author=$3 and r.id<>s.id and not s.banned and not r.banned
      and (r.reason is null or r.until<=$4) and not (s.blocked ? r.id::text or r.blocked ? s.id::text)
      and (r.desk->'prefs'->s.id::text->>'muted') is distinct from 'true'
      and (r.desk->'notices'->>'Messages') is distinct from 'false'`,
    [group, messageId, from, Date.now()],
  );
  const event: Event = { category: 'Messages', kind: 'message', group, messageId, from };
  await Promise.allSettled(
    rows.map((d) => {
      const text = d.body.startsWith('[bc-video:') ? 'Video' : d.body;
      const details = pushDetails(d.prefs, 'message', d.name, { id: messageId, by: from, at: d.sent, text }, d.title);
      return dispatch(d, event, details, d.sent);
    }),
  );
}
