import { verifyPassword } from './legacy';
import { and, eq, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { accounts, audit, conversations, media, moments, signals } from '@/db/schema';
import { blankRoom } from '@/lib/model';
import { HttpError, attempt, log, signOut, type Account } from './access';
import { emit } from './events';
import { valid } from './validation';

export async function removeAccount(a: Account, input: unknown) {
  const body = valid(z.object({ confirmation: z.literal('DELETE'), password: z.string().max(128).optional() }), input);
  if (a.password) {
    await attempt();
    if (!body.password || !(await verifyPassword(a, body.password, false))) {
      await log('Sign-in failed', a.username || 'Guest', a.id, 'Account deletion confirmation');
      throw new HttpError('Check your password and try again.', 401);
    }
  }
  const peers = await db.transaction(async (tx) => {
    const ids = await tx
      .select({ a: conversations.a, b: conversations.b })
      .from(conversations)
      .where(or(eq(conversations.a, a.id), eq(conversations.b, a.id)));
    const related = await tx.execute(
      sql`select case when sender=${a.id} then recipient else sender end as peer from bkcho.friends where ${a.id} in(sender,recipient)
      union select case when follower=${a.id} then target else follower end as peer from bkcho.follows where ${a.id} in (follower,target)`,
    );
    const touched = await tx
      .select()
      .from(moments)
      .where(
        or(
          sql`${moments.post}->'hearts' ? ${a.id}`,
          sql`${moments.post}->'comments' @> ${JSON.stringify([{ by: a.id }])}::jsonb`,
        ),
      )
      .for('update');
    for (const { id, post } of touched) {
      post.comments = post.comments.filter((c) => c.by !== a.id);
      post.hearts = post.hearts.filter((key) => key !== a.id);
      await tx.update(moments).set({ post }).where(eq(moments.id, id));
    }
    await tx
      .update(accounts)
      .set({ blocked: sql`${accounts.blocked} - ${a.id}::text` })
      .where(sql`${accounts.blocked} ? ${a.id}`);
    await tx
      .update(audit)
      .set({
        actor: 'Deleted account',
        ip: 'Redacted',
        location: 'Redacted',
        device: 'Redacted',
        detail: null,
        account: null,
      })
      .where(eq(audit.account, a.id));
    await tx.delete(media).where(eq(media.peer, a.id));
    // Foreign keys remove the user's sessions, owned media and moments, rooms, call rows and live signals.
    await tx.execute(sql`update bkcho.chat_members set role='owner' where (gid,person) in
      (select distinct on (m.gid) m.gid,m.person from bkcho.chat_members m join bkcho.chat_members o on m.gid=o.gid
       where o.person=${a.id} and o.role='owner' and m.role in ('admin','member') order by m.gid,m.role,m.joined)`);
    await tx.execute(
      sql`delete from bkcho.chat_groups g where exists(select from bkcho.chat_members m where m.gid=g.id and m.person=${a.id} and m.role='owner') and not exists(select from bkcho.chat_members m where m.gid=g.id and m.person<>${a.id} and m.role='owner')`,
    );
    await tx.delete(accounts).where(eq(accounts.id, a.id));
    return [...new Set([...ids.map((c) => (c.a === a.id ? c.b : c.a)), ...related.rows.map((r) => r.peer as string)])];
  });
  await signOut();
  await Promise.allSettled([...peers, a.id].map((id) => emit(id, { type: 'gone', by: a.id })));
}
export async function blockUser(a: Account, peer: string, block: boolean) {
  if (!a.password || peer === a.id) throw new HttpError('Invalid contact.');
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ blocked: accounts.blocked })
      .from(accounts)
      .where(eq(accounts.id, a.id))
      .for('update');
    const ids = new Set(current.blocked);
    if (block) ids.add(peer);
    else ids.delete(peer);
    await tx
      .update(accounts)
      .set({ blocked: [...ids] })
      .where(eq(accounts.id, a.id));
    if (!block) return;
    await tx.execute(
      sql`delete from bkcho.friends where ${a.id} in(sender,recipient) and ${peer} in(sender,recipient)`,
    );
    await tx.execute(sql`delete from bkcho.follows where ${a.id} in(follower,target) and ${peer} in(follower,target)`);
    await tx.execute(sql`delete from bkcho.plans where ${a.id} in(owner,peer) and ${peer} in(owner,peer)`);
    await tx
      .delete(signals)
      .where(or(and(eq(signals.from, a.id), eq(signals.to, peer)), and(eq(signals.from, peer), eq(signals.to, a.id))));
    const [one, two] = [a.id, peer].sort(),
      where = and(eq(conversations.a, one), eq(conversations.b, two));
    const [record] = await tx.select().from(conversations).where(where).for('update');
    if (!record) return;
    const r = record.room;
    r.bond = blankRoom().bond;
    delete r.matches;
    delete r.consent;
    r.drawing = [];
    r.letters = r.letters.filter(
      (l) => !l.ephemeral && !['request', 'pulse', 'game', 'invite', 'affection'].includes(l.kind || ''),
    );
    r.typing = {};
    await tx.update(conversations).set({ room: r, changed: Date.now() }).where(where);
  });
  await Promise.allSettled([
    emit(peer, { type: block ? 'gone' : 'refresh', by: a.id }),
    emit(a.id, { type: 'refresh', by: peer }),
  ]);
}
