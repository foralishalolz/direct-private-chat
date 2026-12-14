import { verifyPublicImage } from '@/server/images';
import { db } from '@/db';
import { accounts } from '@/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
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
  same,
  signIn,
  signOut,
  self,
  type Account,
} from '@/server/access';
import { handle, profile, valid } from '@/server/validation';
import { friends, guest, seedDesk } from '@/lib/seed';
import { type Desk } from '@/lib/model';
import { bootstrap } from '@/server/live';
import { removeAccount } from '@/server/lifecycle';

async function boot(a: Account) {
  return Response.json(await bootstrap(a), { headers: { 'Cache-Control': 'private, no-store' } });
}
async function newDevice() {
  await attempt(false, true);
  const id = crypto.randomUUID(),
    g = guest(id),
    created = Date.now();
  const [a] = await db
    .insert(accounts)
    .values({ id, name: g.name, pic: g.pic, bio: g.bio, created, desk: seedDesk(id, created) })
    .returning();
  await signIn(id);
  await log('New device', 'Guest', id);
  return boot(a);
}
export async function POST(req: Request) {
  try {
    check(req);
    const body = await req.json();
    if (!body || typeof body.op !== 'string') throw new HttpError('Invalid request.');
    if (body.op === 'check')
      return Response.json(
        { owner: (await renew()) || null },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    const a = await account(true);
    if (body.op === 'start') return a ? await boot(a) : await newDevice();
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
      const test = await encode(password, target?.password?.split(':')[0]);
      if (!target?.password || !same(test, target.password)) {
        await log('Sign-in failed', username, target?.id);
        throw new HttpError('Check your username and password.', 401);
      }
      await signOut();
      await signIn(target.id);
      await log(lock(target) ? 'Sign-in blocked' : 'Signed in', username, target.id);
      return await boot(target);
    }
    if (!a && body.op === 'logout') return await newDevice();
    if (!a) throw new Reconnect();
    if (body.op === 'deleteAccount') {
      await removeAccount(a, body);
      return await newDevice();
    }
    if (body.op === 'logout') {
      await signOut();
      await log('Signed out', a.username || 'Guest', a.id);
      return await newDevice();
    }
    if (body.op === 'appeal' && lock(a) && !a.appeal) {
      const appeal = valid(z.string().trim().min(10).max(1500), body.text);
      await db.update(accounts).set({ appeal, appealedAt: Date.now() }).where(eq(accounts.id, a.id));
      await log('Appeal filed', a.username || 'Guest', a.id);
      return Response.json({ ok: true });
    }
    if (lock(a)) throw new HttpError('Account suspended.', 403);
    if (body.op === 'save') {
      // Only this account's personal preferences and simulated conversations belong in this document.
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
        Object.keys(d.rooms).some((id) => !friends.some((p) => p.id === id)) ||
        ![d.seen, d.calls, d.favorites, d.saved, d.moments, d.listened, d.removedMail].every(Array.isArray)
      )
        throw new HttpError('Invalid settings.');
      await db.update(accounts).set({ desk: d }).where(eq(accounts.id, a.id));
      return Response.json({ ok: true });
    }
    if (body.op === 'register' || body.op === 'edit') {
      if (body.op === 'register' && a.password) throw new HttpError('Already registered.', 409);
      const data = valid(profile, body.profile),
        register = body.op === 'register' && !a.password;
      if (friends.some((f) => f.username === data.username) && a.username !== data.username)
        throw new HttpError('This username is taken.');
      if (register) await attempt();
      if (data.pic !== a.pic) await verifyPublicImage(a.id, data.pic);
      const password = register ? await encode(valid(z.string().min(10).max(128), body.password)) : undefined;
      const [result] = await db
        .update(accounts)
        .set({ ...data, username: register || a.password ? data.username : null, password })
        .where(register ? and(eq(accounts.id, a.id), isNull(accounts.password)) : eq(accounts.id, a.id))
        .returning();
      if (!result) throw new HttpError('Account changed. Reload this tab.', 409);
      if (register) {
        await signOut();
        await signIn(a.id);
        await log('Registered', data.username, a.id);
      }
      return Response.json({ user: self(result) });
    }
    throw new HttpError('Invalid request.');
  } catch (e) {
    return fail(e);
  }
}
