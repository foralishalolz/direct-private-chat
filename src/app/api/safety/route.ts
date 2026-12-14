import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { conversations, moments, reports } from '@/db/schema';
import { check, fail, HttpError, log, requireAccount } from '@/server/access';
import { blockUser } from '@/server/lifecycle';
import { eligible } from '@/server/live';
import { valid } from '@/server/validation';
import { dayMs } from '@/lib/model';

const command = z.discriminatedUnion('op', [
  z.object({ op: z.literal('block'), subject: z.uuid(), on: z.boolean() }),
  z.object({
    op: z.literal('report'),
    subject: z.uuid(),
    kind: z.enum(['Profile', 'Message', 'Moment']),
    item: z.uuid().optional(),
    category: z.enum(['Spam', 'Impersonation', 'Harassment', 'Unsafe content', 'Other']),
    note: z.string().trim().max(1500),
  }),
]);
export async function POST(req: Request) {
  try {
    check(req, 8500);
    const a = await requireAccount(),
      c = valid(command, await req.json());
    if (c.op === 'block') {
      await blockUser(a, c.subject, c.on);
      return Response.json({ ok: true });
    }
    await eligible(a, c.subject);
    if (c.kind === 'Message') {
      const [one, two] = [a.id, c.subject].sort();
      const [r] = await db
        .select()
        .from(conversations)
        .where(and(eq(conversations.a, one), eq(conversations.b, two)));
      if (
        !r?.room.letters.some(
          (l) => l.id === c.item && l.by === c.subject && l.at > (r.room.cleared?.[a.id] || 0),
        )
      )
        throw new HttpError('Message unavailable.', 404);
    }
    if (c.kind === 'Moment') {
      if (!c.item) throw new HttpError('Select a moment.');
      const [post] = await db
        .select()
        .from(moments)
        .where(and(eq(moments.owner, c.subject), eq(moments.id, c.item)));
      if (!post || (!post.highlighted && Date.now() - post.created > dayMs))
        throw new HttpError('Moment unavailable.', 404);
    }
    const [existing] = await db
      .select({ id: reports.id })
      .from(reports)
      .where(
        and(
          eq(reports.reporter, a.id),
          eq(reports.subject, c.subject),
          eq(reports.kind, c.kind),
          c.item ? eq(reports.item, c.item) : isNull(reports.item),
          isNull(reports.resolved),
          gt(reports.at, Date.now() - dayMs),
        ),
      );
    if (!existing) {
      await db
        .insert(reports)
        .values({
          reporter: a.id,
          subject: c.subject,
          kind: c.kind,
          item: c.item,
          category: c.category,
          note: c.note,
          at: Date.now(),
        });
      await log('Report received', 'Community', c.subject, c.kind + ' · ' + c.category);
    }
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
