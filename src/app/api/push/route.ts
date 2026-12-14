import { z } from 'zod';
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import { db } from '@/db';
import { subscriptions } from '@/db/schema';
import { check, fail, HttpError, requireAccount, session } from '@/server/access';
import { pushConfig, trustedPushOrigin, dispatch } from '@/server/push';
import { valid } from '@/server/validation';

const subscription = z.object({
  endpoint: z.string().max(2500).refine(trustedPushOrigin),
  keys: z.object({ auth: z.string().regex(/^[\w-]{22}={0,2}$/), p256dh: z.string().regex(/^[\w-]{87}=?$/) }),
});
async function access(req: Request) {
  check(req, 5500);
  const person = await requireAccount(),
    s = await session();
  if (!s || s.account !== person.id) throw new HttpError('Sign in again to manage notifications.', 401);
  return {
    id: person.id,
    device: s.hash,
    where: and(eq(subscriptions.owner, person.id), eq(subscriptions.device, s.hash)),
  };
}
export async function GET(req: Request) {
  try {
    const { where } = await access(req);
    const [row] = await db.select({ id: subscriptions.id }).from(subscriptions).where(where);
    return Response.json(
      { key: pushConfig()?.publicKey || null, enabled: !!row },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    const { id, device, where } = await access(req);
    const body = await req.json();
    if (body.op === 'off') {
      await db.delete(subscriptions).where(where);
      return Response.json({ enabled: false });
    }
    if (!pushConfig()) throw new HttpError('Web Push isn’t configured on this server.', 503);
    if (body.op === 'test') {
      const [d] = await db
        .update(subscriptions)
        .set({ lastTest: Date.now() })
        .where(and(where, or(isNull(subscriptions.lastTest), lt(subscriptions.lastTest, Date.now() - 10000))))
        .returning();
      if (!d) throw new HttpError('Enable this device or wait 10 seconds to try again.', 429);
      if (!(await dispatch(d, { category: 'Messages', kind: 'test', from: id })))
        throw new HttpError(
          'The push provider couldn’t deliver this test. Re-enable notifications and try again.',
          502,
        );
      return Response.json({ ok: true });
    }
    if (body.op !== 'on') throw new HttpError('Choose a notification setting.');
    const sub = valid(subscription, body.subscription);
    const values = {
      owner: id,
      device,
      created: Date.now(),
      auth: sub.keys.auth,
      publicKey: sub.keys.p256dh,
      endpoint: sub.endpoint,
    };
    await db.transaction(async (tx) => {
      await tx.delete(subscriptions).where(where);
      await tx
        .insert(subscriptions)
        .values(values)
        .onConflictDoUpdate({ target: subscriptions.endpoint, set: values });
    });
    return Response.json({ enabled: true });
  } catch (e) {
    return fail(e);
  }
}
