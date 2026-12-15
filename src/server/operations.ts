import { and, eq, desc, gt, or, count, max, sql } from 'drizzle-orm';
import { db } from '@/db';
import { accounts, appStatus, audit, callRecords, conversations, moments, reports, sessions } from '@/db/schema';
import { dayMs, preview, type Letter } from '@/lib/model';
import type { Dashboard, Evidence } from '@/lib/ops';
import { HttpError, log, opsHost, session } from './access';
import { refresh } from './events';

export async function authorize() {
  if (!process.env.ADMIN_PASSWORD || !(await opsHost()) || !(await session(true))?.staff)
    throw new HttpError('Sign in to the operations console.', 401);
}
export async function overview(): Promise<Dashboard> {
  const now = Date.now();
  const [rows, history, active, flags, threads, posts, calls, status] = await Promise.all([
    db
      .select({
        id: accounts.id,
        name: accounts.name,
        username: accounts.username,
        pic: accounts.pic,
        bio: accounts.bio,
        created: accounts.created,
        reason: accounts.reason,
        banned: accounts.banned,
        restriction: accounts.restriction,
        until: accounts.until,
        appeal: accounts.appeal,
        appealedAt: accounts.appealedAt,
      })
      .from(accounts)
      .orderBy(desc(sql`${accounts.username} is not null`), desc(accounts.created))
      .limit(2000),
    db.select().from(audit).orderBy(desc(audit.at)).limit(2500),
    db
      .select({ id: sessions.account, n: count(), expires: max(sessions.expires) })
      .from(sessions)
      .where(and(eq(sessions.staff, false), gt(sessions.expires, now)))
      .groupBy(sessions.account),
    db.select().from(reports).orderBy(desc(reports.at)).limit(1000),
    db
      .select({
        a: conversations.a,
        b: conversations.b,
        changed: conversations.changed,
        total: sql<number>`jsonb_array_length(${conversations.room}->'letters')`,
        couple: sql<boolean>`(${conversations.room}->'bond'->>'active')::boolean`,
      })
      .from(conversations)
      .orderBy(desc(conversations.changed))
      .limit(1200),
    db
      .select({ post: moments.post })
      .from(moments)
      .where(or(gt(moments.created, now - dayMs), eq(moments.highlighted, true)))
      .orderBy(desc(moments.created))
      .limit(1000),
    db.select().from(callRecords).orderBy(desc(callRecords.started)).limit(1000),
    db.select().from(appStatus).then((rows) => rows[0] || { mode: 'online', title: null, message: null, updatedAt: now }),
  ]);
  const live = new Map(active.map((s) => [s.id, s]));
  return {
    users: rows.map((r) => ({
      ...r,
      sessions: live.get(r.id)?.n || 0,
      expires: live.get(r.id)?.expires || undefined,
    })),
    history,
    reports: flags,
    threads,
    posts: posts.map((p) => p.post),
    calls: calls.map((c) =>
      c.status === 'Ringing' && now - c.started > 42000 ? { ...c, status: 'Missed' } : c,
    ),
    status: { mode: status.mode, title: status.title, message: status.message, updatedAt: Number(status.updatedAt) },
  };
}
const allowed = (l: Letter, cutoff: number) => !l.ephemeral && l.at > cutoff && l.kind !== 'once';
export async function inspect(a: string, b: string, reason: string) {
  const [one, two] = [a, b].sort();
  const [thread] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.a, one), eq(conversations.b, two)));
  if (!thread) throw new HttpError('Conversation no longer available.', 404);
  const { letters, cleared } = thread.room,
    cutoff = Math.max(cleared?.[a] || 0, cleared?.[b] || 0);
  await log('Conversation reviewed', 'Operator', one, `With ${two.slice(0, 8)} · ${reason}`);
  const items: Evidence[] = letters
    .filter((l) => allowed(l, cutoff))
    .map((l) => ({
      id: l.id,
      by: l.by,
      at: l.at,
      kind: l.kind,
      edited: l.edited,
      text: l.kind ? preview(l) : l.text,
    }));
  return items;
}
export async function removeMessage(a: string, b: string, item: string, reason: string) {
  const [one, two] = [a, b].sort();
  const author = await db.transaction(async (tx) => {
    const where = and(eq(conversations.a, one), eq(conversations.b, two));
    const [thread] = await tx.select().from(conversations).where(where).for('update');
    const l = thread?.room.letters.find((m) => m.id === item);
    if (!l || !allowed(l, Math.max(thread.room.cleared?.[one] || 0, thread.room.cleared?.[two] || 0)))
      throw new HttpError('Message unavailable.', 404);
    thread.room.letters = thread.room.letters.filter((m) => m.id !== item);
    await tx.update(conversations).set({ room: thread.room, changed: Date.now() }).where(where);
    return l.by;
  });
  await log('Message removed', 'Operator', author, `${item.slice(0, 8)} · ${reason}`);
  await Promise.all([refresh(one, two), refresh(two, one)]);
}
export async function moderatePost(id: string, comment: string | undefined, reason: string) {
  const target = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(moments).where(eq(moments.id, id)).for('update');
    if (!row) throw new HttpError('Moment no longer available.', 404);
    if (comment) {
      const c = row.post.comments.find((c) => c.id === comment);
      if (!c) throw new HttpError('Comment no longer available.', 404);
      row.post.comments = row.post.comments.filter((c) => c.id !== comment);
      await tx.update(moments).set({ post: row.post }).where(eq(moments.id, id));
      return c.by;
    }
    await tx.delete(moments).where(eq(moments.id, id));
    return row.owner;
  });
  await log(comment ? 'Comment removed' : 'Moment removed', 'Operator', target, reason);
  await refresh(target, target);
}
