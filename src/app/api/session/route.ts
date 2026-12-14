import { verifyPublicImage } from '@/server/images';
import { db } from '@/db';
import { accounts, sessions } from '@/db/schema';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  account,
  renew,
  Reconnect,
  attempt,
  check,
  encode,
  fail,
  HttpError,
  lock,
  log,
  signIn,
  signOut,
  self,
  type Account,
} from '@/server/access';
import { handle, profile, valid } from '@/server/validation';
import { guest, seedDesk } from '@/lib/seed';
import { verifyPassword } from '@/server/legacy';
import { dayMs, emptyLive, type Desk } from '@/lib/model';
import { bootstrap } from '@/server/live';
import { removeAccount } from '@/server/lifecycle';

async function boot(a: Account) {
  return Response.json(await bootstrap(a), { headers: { 'Cache-Control': 'private, no-store' } });
}
function home() {
  return Response.json(
    { user: guest(), desk: seedDesk(), live: emptyLive() },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
export async function POST(req: Request) {
  try {
    check(req);
    const body = await req.json();
    if (!body || typeof body.op !== 'string') throw new HttpError('Invalid request.');
    if (body.op === 'check')
      return Response.json({ owner: (await renew()) || null }, { headers: { 'Cache-Control': 'private, no-store' } });
    const a = await account(true);
    if (body.op === 'start') return a ? await boot(a) : home();
    if (body.op === 'login') {
      await attempt();
      const input = handle.safeParse(body.username);
      if (!input.success) {
        await log('Sign-in failed', 'Invalid username');
        throw new HttpError('Check your username and password.', 401);
      }
      const username = input.data,
        password = valid(z.string().max(128), body.password);
      const [target] = await db.select().from(accounts).where(eq(accounts.username, username));
      if (!(await verifyPassword(target, password))) {
        await log('Sign-in failed', username, target?.id);
        throw new HttpError('Check your username and password.', 401);
      }
      await signOut();
      if (target.desk.welcomeUntil && !lock(target)) {
        await db
          .update(accounts)
          .set({ desk: sql`${accounts.desk} - 'welcomeUntil'` })
          .where(eq(accounts.id, target.id));
        delete target.desk.welcomeUntil;
      }
      await signIn(target.id);
      await log(lock(target) ? 'Sign-in blocked' : 'Signed in', username, target.id);
      return await boot(target);
    }
    if (!a && body.op === 'logout') return home();
    if (body.op === 'register') {
      if (a) throw new HttpError('Already registered.', 409);
      await attempt(false, true);
      const data = valid(profile, body.profile),
        id = crypto.randomUUID();
      if (data.pic) await verifyPublicImage(id, data.pic);
      const password = await encode(valid(z.string().min(10).max(128), body.password));
      const [created] = await db
        .insert(accounts)
        .values({
          ...data,
          id,
          password,
          desk: { ...seedDesk(), welcomeUntil: Date.now() + dayMs },
          created: Date.now(),
        })
        .returning();
      await signOut();
      await signIn(id);
      await log('Registered', data.username, id);
      return await boot(created);
    }
    if (!a) throw new Reconnect();
    if (body.op === 'deleteAccount') {
      await removeAccount(a, body);
      return home();
    }
    if (body.op === 'logout') {
      await db.update(accounts).set({ activity: 'Away', activeMs: Date.now() }).where(eq(accounts.id, a.id));
      await signOut();
      await log('Signed out', a.username || 'Guest', a.id);
      return home();
    }
    if (body.op === 'appeal' && lock(a) && !a.appeal) {
      const appeal = valid(z.string().trim().min(10).max(1500), body.text);
      await db.update(accounts).set({ appeal, appealedAt: Date.now() }).where(eq(accounts.id, a.id));
      await log('Appeal filed', a.username || 'Guest', a.id);
      return Response.json({ ok: true });
    }
    if (lock(a)) throw new HttpError('Account suspended.', 403);
    if (body.op === 'save') {
      if (body.owner !== a.id) throw new HttpError('Session changed. Reload this tab.', 409);
      const d = body.desk as Desk;
      if (
        !d ||
        typeof d.dark !== 'boolean' ||
        !d.prefs ||
        !d.rooms ||
        Array.isArray(d.rooms) ||
        Array.isArray(d.prefs) ||
        Object.values(d.rooms).some(
          (r) => !r || !Array.isArray(r.letters) || !Array.isArray(r.drawing) || !r.bond || !r.reads,
        ) ||
        !z.array(z.string()).safeParse(d.favorites).success ||
        !z.array(z.object({ person: z.string() })).safeParse(d.calls).success ||
        Object.keys(d.rooms).length ||
        d.moments?.length ||
        [d.receipts, d.typing, d.presence, d.privateAccount, d.sounds, d.banners].some(
          (v) => v !== undefined && typeof v !== 'boolean',
        ) ||
        ![d.seen, d.calls, d.favorites, d.saved, d.moments, d.listened, d.removedMail].every(Array.isArray)
      )
        throw new HttpError('Invalid settings.');
      if (
        !z.record(z.string(), z.array(z.string())).optional().safeParse(d.hidden).success ||
        !z
          .record(z.string(), z.array(z.object({ id: z.string(), by: z.string(), text: z.string(), at: z.number() })))
          .optional()
          .safeParse(d.bookmarks).success
      )
        throw new HttpError('Invalid preferences.');
      d.history = a.desk.history;
      // A client can finish onboarding, but cannot restart or extend it.
      d.welcomeUntil = d.welcomeUntil ? a.desk.welcomeUntil : undefined;
      await db.update(accounts).set({ desk: d }).where(eq(accounts.id, a.id));
      return Response.json({ ok: true });
    }
    if (body.op === 'password') {
      await attempt();
      const current = valid(z.string().min(1).max(128), body.current);
      const next = valid(z.string().min(10).max(128), body.password);
      if (!(await verifyPassword(a, current, false))) {
        await log('Sign-in failed', a.username!, a.id, 'Password change');
        throw new HttpError('Check your current password.', 401);
      }
      if (next === current) throw new HttpError('Choose a different password.');
      const password = await encode(next);
      await db.transaction(async (tx) => {
        const changed = await tx
          .update(accounts)
          .set({ password })
          .where(and(eq(accounts.id, a.id), eq(accounts.password, a.password!)))
          .returning({ id: accounts.id });
        if (!changed.length) throw new Reconnect();
        await tx.delete(sessions).where(eq(sessions.account, a.id));
      });
      await signIn(a.id);
      await log('Changed password', a.username!, a.id);
      return Response.json({ ok: true });
    }
    if (body.op === 'edit') {
      const data = valid(profile, body.profile);
      if (data.pic && data.pic !== a.pic) await verifyPublicImage(a.id, data.pic);
      const [result] = await db.update(accounts).set(data).where(eq(accounts.id, a.id)).returning();
      return Response.json({ user: self(result) });
    }
    throw new HttpError('Invalid request.');
  } catch (e) {
    return fail(e);
  }
}
