import { validateBanners } from '@/server/banners';
import { bannerModes } from '@/lib/model';
import { detailsSchema, photoSchema, circleSchema, protectProfiles } from '@/server/visibility';
import { pool } from '@/db';
import { fonts, typefaces, bubbleEffects, screenEffects } from '@/lib/model';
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
    if (body.op === 'messageDefaults') {
      const v = valid(
        z.object({
          font: z.enum(typefaces),
          style: z.enum(fonts),
          fx: z.enum(['None', 'Automatic', ...bubbleEffects, ...screenEffects]),
        }),
        body.value,
      );
      const defaults = {
        defaultFont: v.font,
        defaultStyle: v.style,
        defaultEffect: v.fx === 'Automatic' ? undefined : v.fx,
      };
      await db
        .update(accounts)
        .set({ desk: sql`(${accounts.desk} - 'defaultEffect') || ${JSON.stringify(defaults)}::jsonb` })
        .where(eq(accounts.id, a.id));
      return Response.json({ defaults });
    }
    if (body.op === 'audienceList') {
      const data = await pool.query(
        `select p.id,p.name,p.username,'' as pic,e.friend is not null as friend from bkcho.accounts p
       left join bkcho.edges e on e.person=$1 and e.friend=p.id
       where (e.friend is not null or p.id=any($2::uuid[])) and p.id<>$1 and not p.banned and not p.blocked ? $1::uuid::text and not p.id=any($3::uuid[]) and p.username is not null order by p.name`,
        [a.id, [...(a.desk.photoPolicy?.ids ?? []), ...(a.desk.closeFriends ?? [])], a.blocked],
      );
      return Response.json(await protectProfiles(a.id, data.rows), {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }
    if (body.op === 'bannerPrivacy' || body.op === 'profileBanners') {
      const values =
        body.op === 'bannerPrivacy'
          ? { bannerMode: valid(z.enum(bannerModes), body.mode) }
          : { profileBanners: await validateBanners(a.id, body.cards) };
      const [result] = await db
        .update(accounts)
        .set({ desk: sql`${accounts.desk} || ${JSON.stringify(values)}::jsonb` })
        .where(eq(accounts.id, a.id))
        .returning();
      return Response.json({ user: self(result) });
    }
    if (body.op === 'photoPolicy' || body.op === 'closeFriends') {
      const field = body.op === 'photoPolicy' ? 'photoPolicy' : 'closeFriends';
      const value = field === 'photoPolicy' ? valid(photoSchema, body.value) : valid(circleSchema, body.value);
      const [result] = await db
        .update(accounts)
        .set({ desk: sql`${accounts.desk} || ${JSON.stringify({ [field]: value })}::jsonb` })
        .where(eq(accounts.id, a.id))
        .returning();
      return Response.json({ user: self(result) });
    }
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
        [d.receipts, d.typing, d.presence, d.privateAccount, d.sounds, d.banners, d.previews, d.ringtone, d.vibration].some(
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
      // Independent edits and privacy changes must survive a stale tab's general save.
      delete d.pushPreview;
      delete d.stickerPacks;
      delete d.details;
      delete d.profileBanners;
      delete d.passwordChangedAt;
      delete d.bannerMode;
      delete d.photoPolicy;
      delete d.closeFriends;
      delete d.defaultFont;
      delete d.defaultStyle;
      delete d.defaultEffect;
      await db
        .update(accounts)
        .set({
          desk: sql`${JSON.stringify(d)}::jsonb || jsonb_strip_nulls(jsonb_build_object('pushPreview',${accounts.desk}->'pushPreview','stickerPacks',${accounts.desk}->'stickerPacks','profileBanners',${accounts.desk}->'profileBanners','passwordChangedAt',${accounts.desk}->'passwordChangedAt','bannerMode',${accounts.desk}->'bannerMode','defaultStyle',${accounts.desk}->'defaultStyle','defaultFont',${accounts.desk}->'defaultFont','defaultEffect',${accounts.desk}->'defaultEffect','details',${accounts.desk}->'details','photoPolicy',${accounts.desk}->'photoPolicy','closeFriends',${accounts.desk}->'closeFriends'))`,
        })
        .where(eq(accounts.id, a.id));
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
          .set({
            password,
            desk: sql`${accounts.desk} || jsonb_build_object('passwordChangedAt',${Date.now()}::bigint)`,
          })
          .where(and(eq(accounts.id, a.id), eq(accounts.password, a.password!)))
          .returning({ id: accounts.id });
        if (!changed.length) throw new Reconnect();
        await tx.delete(sessions).where(eq(sessions.account, a.id));
      });
      await signIn(a.id);
      await log('Changed password', a.username!, a.id);
      const [fresh] = await db.select().from(accounts).where(eq(accounts.id, a.id));
      return Response.json({ ok: true, user: self(fresh) });
    }
    if (body.op === 'edit') {
      const data = valid(profile, body.profile);
      if (data.pic && data.pic !== a.pic) await verifyPublicImage(a.id, data.pic);
      const details = valid(detailsSchema.optional(), body.details);
      const result = await db.transaction(async (tx) => {
        const [old] = await tx.select({ pic: accounts.pic }).from(accounts).where(eq(accounts.id, a.id)).for('update');
        if (!old) throw new Reconnect();
        if (data.pic) {
          const saved =
            await tx.execute(sql`update bkcho.media set mime=case when mime like 'image/%' then 'avatar:'||mime else mime end
           where owner=${a.id} and id=${data.pic.slice('/api/media/'.length)} and share and not once and
           (mime like 'image/%' or mime like 'avatar:image/%') returning id`);
          if (!saved.rowCount) throw new HttpError('Photo unavailable. Choose a new profile photo.');
        }
        if (old.pic !== data.pic && old.pic.startsWith('/api/media/')) {
          await tx.execute(
            sql`update bkcho.media set mime=substr(mime,8) where owner=${a.id} and id=${old.pic.slice('/api/media/'.length)} and mime like 'avatar:image/%'`,
          );
        }
        const [result] = await tx
          .update(accounts)
          .set({
            ...data,
            ...(details ? { desk: sql`${accounts.desk} || ${JSON.stringify({ details })}::jsonb` } : {}),
          })
          .where(eq(accounts.id, a.id))
          .returning();
        return result;
      });
      return Response.json({ user: self(result) });
    }
    throw new HttpError('Invalid request.');
  } catch (e) {
    return fail(e);
  }
}
