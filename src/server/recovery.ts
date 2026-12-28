import { createHash, randomBytes } from 'node:crypto';
import { headers } from 'next/headers';
import { z } from 'zod';
import { db, pool } from '@/db';
import { sql } from 'drizzle-orm';
import { attempt, encode, HttpError, log, network, Reconnect, requireAccount, type Account } from './access';
import { verifyPassword } from './legacy';
import { handle } from './validation';

export function emailAddress(value: unknown) {
  if (value == null || value === '') return null;
  const email = z.string().trim().toLowerCase().max(254).email().safeParse(value);
  if (!email.success) throw new HttpError('Enter a valid email address.');
  return email.data;
}

function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
export function newBackup() {
  const token = randomBytes(16).toString('hex').toUpperCase();
  return { code: token.match(/.{4}/g)!.join('-'), hash: digest(token) };
}

export async function throttle(kind: string, limit: number, seconds: number, id?: string) {
  const key = digest(kind + ':' + (id ?? network(await headers())));
  const count = await pool.query(
    `insert into bkcho.auth_windows as w(bucket,expires,uses) values ($1,now()+$2*interval '1 second',1)
     on conflict(bucket) do update set
       uses=case when w.expires<=now() then 1 else w.uses+1 end,
       expires=case when w.expires<=now() then excluded.expires else w.expires end
     returning uses`,
    [key, seconds],
  );
  if (count.rows[0].uses > limit) throw new HttpError('Too many attempts. Try again later.', 429);
  if (count.rows[0].uses === 1) await pool.query('delete from bkcho.auth_windows where expires < now()');
}

export function mailAvailable() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RECOVERY_FROM);
}

export async function options(a: Account) {
  const { rows } = await pool.query(
    'select email, verified, backup_hash is not null as saved from bkcho.account_recovery where account=$1',
    [a.id],
  );
  return { email: rows[0]?.email || '', verified: !!rows[0]?.verified, saved: !!rows[0]?.saved, mail: mailAvailable() };
}

// Re-authenticate before a new code or email can replace the previous recovery method.
export async function configure(current: unknown, address: unknown) {
  const a = await requireAccount();
  const email = emailAddress(address);
  await attempt();
  if (typeof current !== 'string' || !current || current.length > 128 || !(await verifyPassword(a, current, false))) {
    await log('Sign-in failed', a.username!, a.id, 'Recovery setup');
    throw new HttpError('Check your current password.', 401);
  }
  const backup = newBackup();
  await db.transaction(async (tx) => {
    const active = await tx.execute(
      sql`select id from bkcho.accounts where id=${a.id} and password=${a.password} for update`,
    );
    if (!active.rowCount) throw new Reconnect();
    await tx.execute(sql`insert into bkcho.account_recovery as r(account,email,backup_hash)
      values(${a.id},${email},${backup.hash}) on conflict (account) do update set
      email=excluded.email, backup_hash=excluded.backup_hash, verified=coalesce(r.email=excluded.email and r.verified,false),
      challenge_hash=null, challenge_kind=null, challenge_until=null`);
  });
  return { code: backup.code, ...(await options(a)) };
}

function codeHash(code: unknown) {
  const token = typeof code === 'string' ? code.replace(/[\s-]/g, '').toUpperCase() : '';
  if (!/^(?:[A-F0-9]{32}|[A-F0-9]{16})$/.test(token)) throw new HttpError('Invalid or expired code.', 400);
  return { hash: digest(token), backup: token.length === 32 };
}

export async function sendChallenge(kind: 'reset' | 'verify', who: string) {
  // Reset requests are answered before the lookup to keep the response identical for all usernames.
  const token = randomBytes(8).toString('hex').toUpperCase();
  const { rows } = await pool.query(
    `update bkcho.account_recovery r set challenge_hash=$1,challenge_kind=$2,
      challenge_until=now()+interval '15 minutes',sent_at=now()
      from bkcho.accounts a where a.id=r.account and a.username=$3 and r.email is not null
      and (($2='reset' and r.verified) or ($2='verify' and not r.verified))
      and (sent_at is null or sent_at<now()-interval '90 seconds') returning r.email`,
    [digest(token), kind, who],
  );
  if (!rows.length) return false;
  const subject = kind === 'verify' ? 'Verify your bitchat email' : 'Reset your bitchat password';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(6500),
    body: JSON.stringify({
      from: process.env.RECOVERY_FROM,
      to: [rows[0].email],
      subject,
      text:
        subject +
        '\n\n' +
        token.match(/.{4}/g)!.join('-') +
        '\n\nThis code expires in 15 minutes. If you didn’t request it, ignore this email.',
    }),
  });
  if (!response.ok) throw new HttpError('Email unavailable. Try again later.', 503);
  return true;
}

export async function verifyAddress(a: Account, code: unknown) {
  await throttle('verify', 8, 900, a.id);
  const result = await pool.query(
    `update bkcho.account_recovery set verified=true,challenge_hash=null,challenge_kind=null,challenge_until=null
     where account=$1 and challenge_kind='verify' and challenge_hash=$2 and challenge_until>now()`,
    [a.id, codeHash(code).hash],
  );
  if (!result.rowCount) throw new HttpError('Invalid or expired code.');
}

export async function recover(identifier: unknown, code: unknown, password: unknown) {
  await throttle('reset', 12, 900);
  if (typeof password !== 'string' || password.length < 10 || password.length > 128)
    throw new HttpError('Use 10 to 128 characters.');
  const subject = typeof identifier === 'string' ? identifier.trim().toLowerCase().replace(/^@/, '') : '';
  const byEmail = subject.includes('@');
  if (!(byEmail ? emailAddress(subject) : handle.safeParse(subject).success))
    throw new HttpError('Enter a username or email.');
  const { hash, backup } = codeHash(code);
  // A backup code may be paired with either identifier. Email delivery requires verification.
  const next = await encode(password);
  const fresh = newBackup();
  await db.transaction(async (tx) => {
    const found = await tx.execute<{ id: string }>(sql`select a.id from bkcho.accounts a
      join bkcho.account_recovery r on r.account=a.id
      where ${byEmail ? sql`r.email=${subject}` : sql`a.username=${subject}`} and
        ${backup ? sql`r.backup_hash=${hash}` : sql`r.verified and r.challenge_kind='reset' and r.challenge_hash=${hash} and r.challenge_until>now()`}
      for update of a,r`);
    if (found.rowCount !== 1) throw new HttpError('Invalid or expired code.');
    const id = found.rows[0].id;
    await tx.execute(sql`update bkcho.accounts set password=${next},
      desk=desk||jsonb_build_object('passwordChangedAt',${Date.now()}::bigint) where id=${id}`);
    await tx.execute(sql`update bkcho.account_recovery set backup_hash=${fresh.hash},challenge_hash=null,
      challenge_kind=null,challenge_until=null where account=${id}`);
    await tx.execute(sql`delete from bkcho.app_sessions where account=${id}`);
  });
  return { code: fresh.code };
}
