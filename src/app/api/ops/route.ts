import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { accounts, appStatus, reports, sessions } from '@/db/schema';
import { attempt, check, fail, HttpError, log, opsHost, same, signIn, signOut } from '@/server/access';
import { valid } from '@/server/validation';
import { scopes } from '@/lib/model';
import { emit } from '@/server/events';
import { authorize, inspect, moderatePost, overview, removeMessage } from '@/server/operations';

const options = { headers: { 'Cache-Control': 'private, no-store' } };
const reasonSchema = z.string().trim().min(5).max(350);
const duration = z.number().int().min(1).max(8760);
export async function GET(req: Request) {
  try {
    check(req);
    await authorize();
    return Response.json(await overview(), options);
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    check(req, 5000);
    if (!(await opsHost()) || !process.env.ADMIN_PASSWORD) throw new HttpError('Console unavailable.', 404);
    const b = await req.json();
    if (b.op === 'login') {
      await attempt(true);
      if (typeof b.password !== 'string' || !same(b.password, process.env.ADMIN_PASSWORD)) {
        await log('Staff denied', 'Operator');
        throw new HttpError('Unable to verify credentials.', 401);
      }
      await signOut(true);
      await signIn();
      await log('Staff sign-in', 'Operator');
      return Response.json({ ok: true }, options);
    }
    await authorize();
    if (b.op === 'logout') {
      await log('Staff signed out', 'Operator');
      await signOut(true);
      return Response.json({ ok: true });
    }
    if (b.op === 'setStatus') {
      const mode = valid(z.enum(['online', 'maintenance', 'announcement', 'restricted']), b.mode);
      const title = b.title ? valid(z.string().trim().max(100), b.title) : null;
      const message = b.message ? valid(z.string().trim().max(500), b.message) : null;
      await db
        .update(appStatus)
        .set({ mode, title, message, updatedAt: Date.now() })
        .where(eq(appStatus.id, 1));
      await log('App status changed', 'Operator', undefined, `${mode}${title ? ': ' + title : ''}`);
      return Response.json({ ok: true }, options);
    }
    const id = valid(z.uuid(), b.id);
    if (b.op === 'inspect') {
      const letters = await inspect(id, valid(z.uuid(), b.peer), valid(reasonSchema, b.reason));
      return Response.json({ letters }, options);
    }
    if (b.op === 'removeMessage')
      await removeMessage(
        id,
        valid(z.uuid(), b.peer),
        valid(z.uuid(), b.item),
        valid(reasonSchema, b.reason),
      );
    else if (b.op === 'removePost')
      await moderatePost(id, valid(z.uuid().optional(), b.comment), valid(reasonSchema, b.reason));
    else if (b.op === 'resolve') {
      const resolution = valid(reasonSchema, b.reason);
      const [r] = await db
        .update(reports)
        .set({ resolved: Date.now(), resolution })
        .where(and(eq(reports.id, id), isNull(reports.resolved)))
        .returning();
      if (!r) throw new HttpError('This report was already closed.', 409);
      await log('Report resolved', 'Operator', r.subject, resolution);
    } else {
      const [target] = await db
        .select({ id: accounts.id, username: accounts.username })
        .from(accounts)
        .where(eq(accounts.id, id));
      if (!target) throw new HttpError('Account not found.', 404);
      const where = eq(accounts.id, id);
      let event = '',
        detail = '';
      if (b.op === 'suspend' || b.op === 'ban') {
        const reason = valid(reasonSchema, b.reason),
          banned = b.op === 'ban';
        if (banned && b.confirmation !== 'BAN') throw new HttpError('Confirm this permanent ban.');
        const hours = banned ? 0 : valid(duration, b.hours);
        await db
          .update(accounts)
          .set({
            banned,
            reason,
            until: banned ? null : Date.now() + hours * 3600000,
            restriction: null,
            appeal: null,
            appealedAt: null,
          })
          .where(where);
        event = banned ? 'Banned' : 'Suspended';
        detail = (banned ? 'Permanent' : hours + 'h') + ' · ' + reason;
      } else if (b.op === 'restrict') {
        const reason = valid(reasonSchema, b.reason),
          hours = valid(duration, b.hours);
        const list = valid(z.array(z.enum(scopes)).min(1).max(scopes.length), b.scopes);
        await db
          .update(accounts)
          .set({
            banned: false,
            reason: null,
            until: null,
            restriction: { reason, scopes: list, until: Date.now() + hours * 3600000 },
            appeal: null,
            appealedAt: null,
          })
          .where(where);
        event = 'Restricted';
        detail = `${hours}h · ${list.join(', ')} · ${reason}`;
      } else if (b.op === 'restore') {
        await db
          .update(accounts)
          .set({
            banned: false,
            reason: null,
            until: null,
            restriction: null,
            appeal: null,
            appealedAt: null,
          })
          .where(where);
        event = 'Restored';
      } else if (b.op === 'revoke') {
        await db.delete(sessions).where(eq(sessions.account, id));
        event = 'Sessions revoked';
      } else if (b.op === 'deny') {
        detail = valid(reasonSchema, b.reason);
        await db.update(accounts).set({ appeal: null, appealedAt: null }).where(where);
        event = 'Appeal declined';
      } else throw new HttpError('Invalid operation.');
      await log(event, 'Operator', id, detail);
      await emit(id, { type: 'access', by: id }).catch(() => {});
    }
    return Response.json({ ok: true }, options);
  } catch (e) {
    return fail(e);
  }
}
