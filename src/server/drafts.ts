import { z } from 'zod';
import { db, pool } from '@/db';
import { conversations } from '@/db/schema';
import { blankRoom, type Consent, type DraftFrame } from '@/lib/model';
import { and, eq, sql } from 'drizzle-orm';
import { eligible } from './live';
import { type Account, HttpError, assertScope } from './access';
import { valid } from './validation';

const choice = z.object({ peer: z.uuid(), sid: z.uuid(), intent: z.enum(['invite', 'accept', 'end']) });
const frame = z.object({
  peer: z.uuid(),
  sid: z.uuid(),
  endpoint: z.uuid().optional(),
  target: z.uuid().optional(),
  packet: z.uuid().optional(),
  kind: z.enum(['hello', 'ack', 'pause', 'ping', 'data', 'spark']),
  seq: z.number().int().nonnegative(),
  payload: z
    .string()
    .max(41000)
    .regex(/^[A-Za-z0-9+/=]*$/),
});

// Store the decision, never a private key or unsent message. Scope acceptance and
// revocation to an invitation so a late tap cannot join a new session.
export async function consent(a: Account, body: unknown) {
  const { peer, sid, intent } = valid(choice, body);
  if (intent !== 'end') {
    assertScope(a, 'Messages');
    await eligible(a, peer);
  }
  const [one, two] = [a.id, peer].sort();
  return db.transaction(async (tx) => {
    const where = and(eq(conversations.a, one), eq(conversations.b, two));
    if (intent === 'invite')
      await tx
        .insert(conversations)
        .values({ a: one, b: two, room: blankRoom(), changed: Date.now() })
        .onConflictDoNothing();
    const [row] = await tx.select().from(conversations).where(where).for('update');
    if (!row) throw new HttpError('This invitation is no longer available.', 409);
    const room = row.room,
      current = room.consent;
    let decision: Consent | null = null;
    if (intent === 'invite') {
      if (current && current.sid !== sid) throw new HttpError('Check your current invitation.', 409);
      decision = current ?? { sid, by: a.id, accepted: false };
    } else if (intent === 'accept') {
      if (current?.sid !== sid || current.by !== peer) throw new HttpError('Invitation unavailable.', 403);
      decision = { ...current, accepted: true };
    } else if (current && current.sid !== sid) throw new HttpError('Invitation changed.', 409);
    if (decision) room.consent = decision;
    else delete room.consent;
    const event = (to: string, by: string) => JSON.stringify({ to, event: { type: 'consent', by, consent: decision } });
    await tx
      .update(conversations)
      .set({ room, changed: Date.now() })
      .where(where)
      .returning({
        remote: sql`pg_notify('bitchat_events',${event(peer, a.id)})`,
        local: sql`pg_notify('bitchat_events',${event(a.id, peer)})`,
      });
    return decision;
  });
}

export async function relay(a: Account, body: unknown) {
  const { peer, ...packet } = valid(frame, body);
  if (a.blocked.includes(peer) || peer === a.id) throw new HttpError('Unavailable.', 403);
  const count = Math.max(1, Math.ceil(packet.payload.length / 5800));
  const frames = Array.from({ length: count }, (_, part) => {
    const event: DraftFrame = {
      type: 'draft',
      by: a.id,
      ...packet,
      part,
      count,
      payload: packet.payload.slice(part * 5800, (part + 1) * 5800),
    };
    return JSON.stringify({ to: peer, event });
  });
  // One round trip even for large Unicode drafts. Every part stays below
  // PostgreSQL's NOTIFY limit. Recheck consent and access on each relay.
  const r = await pool.query(
    `select pg_notify('bitchat_events',packet) from bkcho.conversations c
 join bkcho.accounts p on p.id=$2::uuid cross join unnest($4::text[]) packet
 where c.a=least($1::uuid,$2::uuid) and c.b=greatest($1::uuid,$2::uuid)
 and c.room#>>'{consent,sid}'=$3 and c.room#>>'{consent,accepted}'='true'
 and not(p.blocked ? $1::text) and not p.banned and (p.reason is null or p.until<extract(epoch from now())*1000) and p.username is not null
 and (coalesce(p.desk->>'privateAccount','false')!='true' or exists(select 1 from bkcho.edges where person=$1::uuid and friend=$2::uuid))`,
    [a.id, peer, packet.sid, frames],
  );
  if (!r.rowCount) throw new HttpError('Live Mode is no longer available.', 409);
}
