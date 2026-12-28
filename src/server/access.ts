import { cookies, headers } from 'next/headers';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

import { and, count, eq, gt, inArray, lt } from 'drizzle-orm';
import { db } from '@/db';
import { accounts, audit, sessions } from '@/db/schema';
import { dayMs, type Lock, type Self, type Scope, type Restriction } from '@/lib/model';

export type Account = typeof accounts.$inferSelect;
export class HttpError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export class Reconnect extends HttpError {
  constructor() {
    super('Please sign in again to continue.', 401);
  }
}
export function fail(error: unknown) {
  if (error instanceof Reconnect)
    return Response.json(
      { code: 'AUTH_REQUIRED', error: error.message },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
  if (error instanceof SyntaxError) return Response.json({ error: 'Invalid request.' }, { status: 400 });
  if ((error as { cause?: { code?: string } })?.cause?.code === '23505')
    return Response.json({ error: 'This username is taken.' }, { status: 409 });
  // Only record a short SQLSTATE or system code. Driver messages can contain personal data.
  const fault = error as { code?: string; cause?: { code?: string } };
  const code = fault?.cause?.code || fault?.code || '';
  console.error('Request failed', /^[A-Z0-9_]{3,22}$/.test(code) ? code : 'UNKNOWN');
  return Response.json({ error: 'Could not complete that request. Try again.' }, { status: 500 });
}
export function check(req: Request, max = 1400000) {
  const origin = req.headers.get('origin');
  if (
    req.method !== 'GET' &&
    origin &&
    origin !== new URL(req.url).origin &&
    origin !== process.env.APP_ORIGIN &&
    origin !== process.env.ADMIN_ORIGIN
  )
    throw new HttpError('Invalid origin.', 403);
  if (req.headers.get('sec-fetch-site') === 'cross-site') throw new HttpError('Not allowed.', 403);
  if (Number(req.headers.get('content-length') || 0) > max) throw new HttpError('File too large.', 413);
  if (req.method === 'POST' && !req.headers.get('content-type')?.startsWith('application/json') && max <= 1400000)
    throw new HttpError('Invalid request.', 415);
}
const digest = (s: string) => createHash('sha256').update(s).digest('hex');
export async function encode(password: string, salt = randomBytes(16).toString('hex')) {
  const hash = await new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
  return salt + ':' + hash.toString('hex');
}
export const same = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(digest(a), 'hex'), Buffer.from(digest(b), 'hex'));
const key = (staff = false) => (staff ? 'bc_ops' : 'bc_device');
async function cookieOptions() {
  const h = await headers();
  const secure =
    !!process.env.VERCEL ||
    process.env.SECURE_COOKIES === 'true' ||
    h.get('x-forwarded-proto')?.split(',')[0].trim() === 'https' ||
    h.get('origin')?.startsWith('https://') === true;
  return {
    httpOnly: true,
    path: '/',
    secure,
    sameSite: 'lax' as const,
  };
}
export async function signOut(staff = false) {
  const jar = await cookies(),
    token = jar.get(key(staff))?.value;
  if (token) await db.delete(sessions).where(eq(sessions.hash, digest(token)));
  jar.set(key(staff), '', { ...(await cookieOptions()), maxAge: 0 });
}
export async function signIn(id?: string, credential?: string) {
  const staff = !id,
    jar = await cookies(),
    token = randomBytes(32).toString('hex');
  const lifetime = (staff ? 0.5 : 45) * dayMs;
  await db.delete(sessions).where(lt(sessions.expires, Date.now()));
  const record = { hash: digest(token), account: id, staff, expires: Date.now() + lifetime };
  if (id && credential) {
    // Serialize the last credential check with resets, before issuing the session.
    await db.transaction(async (tx) => {
      const [active] = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(accounts.id, id), eq(accounts.password, credential)))
        .for('share');
      if (!active) throw new Reconnect();
      await tx.insert(sessions).values(record);
    });
  } else await db.insert(sessions).values(record);
  jar.set(key(staff), token, { ...(await cookieOptions()), maxAge: lifetime / 1000 });
}
// Renew only an existing, valid consumer session, never expired or revoked sessions.
export async function renew() {
  const current = await session();
  if (!current?.account) return;
  if (current.expires - Date.now() > 30 * dayMs) return current.account;
  const jar = await cookies(),
    token = jar.get(key())?.value;
  if (!token) return;
  const [s] = await db
    .update(sessions)
    .set({ expires: Date.now() + 45 * dayMs })
    .where(and(eq(sessions.hash, current.hash), gt(sessions.expires, Date.now()), eq(sessions.staff, false)))
    .returning({ account: sessions.account });
  if (s?.account) jar.set(key(), token, { ...(await cookieOptions()), maxAge: (45 * dayMs) / 1000 });
  return s?.account;
}
export async function session(staff = false) {
  const raw = (await cookies()).get(key(staff))?.value;
  if (!raw) return;
  const [s] = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.hash, digest(raw)), eq(sessions.staff, staff), gt(sessions.expires, Date.now())));
  return s;
}
export function lock(a: Account): Lock | undefined {
  if (a.reason && (a.banned || !a.until || a.until > Date.now()))
    return {
      banned: a.banned,
      reason: a.reason,
      until: a.until,
      reference: a.id.slice(0, 8).toUpperCase(),
      appeal: a.appeal || undefined,
    };
}
export function limit(a: Pick<Account, 'restriction'>): Restriction | undefined {
  return a.restriction && (!a.restriction.until || a.restriction.until > Date.now()) ? a.restriction : undefined;
}
export function assertScope(a: Pick<Account, 'restriction'>, scope: Scope) {
  if (limit(a)?.scopes.includes(scope)) throw new HttpError(`${scope} restricted. Check Profile for details.`, 403);
}
export function self(a: Account): Self {
  return {
    id: a.id,
    name: a.name,
    pic: a.pic,
    details: a.desk.details,
    profileBanners: a.desk.profileBanners,
    bannerMode: a.desk.bannerMode,
    passwordChangedAt: a.desk.passwordChangedAt,
    photoPolicy: a.desk.photoPolicy,
    closeFriends: a.desk.closeFriends,
    username: a.username || '',
    registered: !!a.password,
    bio: a.bio,
    restriction: limit(a),
    blocked: a.blocked,
  };
}
export async function account(allowLocked = false) {
  const raw = (await cookies()).get(key())?.value;
  if (!raw) return;
  const [row] = await db
    .select({ account: accounts })
    .from(sessions)
    .innerJoin(accounts, eq(sessions.account, accounts.id))
    .where(and(eq(sessions.hash, digest(raw)), eq(sessions.staff, false), gt(sessions.expires, Date.now())));
  const a = row?.account;
  if (!a?.password) return;
  if (a && !allowLocked && lock(a)) throw new HttpError('Account suspended.', 403);
  return a;
}
export async function requireAccount() {
  const a = await account();
  if (!a) throw new Reconnect();
  return a;
}
export function network(h: Headers) {
  return (h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',')[0] || 'Local').trim().slice(0, 64);
}
export async function log(event: string, actor: string, id?: string, detail?: string) {
  const h = await headers();
  const raw = h.get('user-agent') || 'Unknown';
  const os = /iPhone|iPod/.test(raw)
    ? 'iOS'
    : /iPad/.test(raw)
      ? 'iPadOS'
      : /Android/.test(raw)
        ? 'Android'
        : /Windows/.test(raw)
          ? 'Windows'
          : /Macintosh/.test(raw)
            ? 'macOS'
            : /Linux/.test(raw)
              ? 'Linux'
              : 'Other';
  const browser = /Edg\//.test(raw)
    ? 'Edge'
    : /Firefox|FxiOS/.test(raw)
      ? 'Firefox'
      : /Chrome|CriOS/.test(raw)
        ? 'Chrome'
        : /Safari/.test(raw)
          ? 'Safari'
          : 'Browser';
  let city = h.get('x-vercel-ip-city') || '';
  try {
    city = decodeURIComponent(city);
  } catch {}
  const location =
    [city, h.get('x-vercel-ip-country-region'), h.get('x-vercel-ip-country') || h.get('cf-ipcountry')]
      .filter(Boolean)
      .join(', ')
      .slice(0, 128) || 'Unknown location';
  await db.insert(audit).values({
    at: Date.now(),
    event,
    detail: detail?.slice(0, 700),
    actor: actor.slice(0, 64),
    account: id,
    ip: network(h),
    location,
    device: browser + ' · ' + os,
  });
}
export async function attempt(staff = false, device = false) {
  const [r] = await db
    .select({ count: count() })
    .from(audit)
    .where(
      and(
        eq(audit.ip, network(await headers())),
        gt(audit.at, Date.now() - 15 * 60000),
        inArray(audit.event, device ? ['Registered'] : staff ? ['Staff denied'] : ['Sign-in failed']),
      ),
    );
  if (r.count >= (device ? 40 : 8)) throw new HttpError('Too many attempts. Try again in 15 minutes.', 429);
}
export async function opsHost() {
  const origin = process.env.ADMIN_ORIGIN;
  if (process.env.VERCEL) return (await headers()).get('host') === 'bitchwyat.vercel.app';
  return !origin || new URL(origin).host === (await headers()).get('host');
}
