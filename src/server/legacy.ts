import { after } from 'next/server';
import { retainAvatar } from './images';
import { pool } from '@/db';
import { encode, same, HttpError, type Account } from './access';

const unavailable = () => new HttpError('Sign-in service temporarily unavailable. Please try again shortly.', 503);

// Only for a restricted Auth gateway (HTTP 402). Imported members have an immutable
// link to their original Auth subject. Keep both the credential and comparison inside
// PostgreSQL and return a boolean only. Never use this after a credential rejection,
// a rate limit, a challenge or an account lock.
async function verifyImported(id: string, link: string, password: string) {
  if (!password || password.includes('\0') || Buffer.byteLength(password) > 72) return false;
  try {
    const { rows } = await pool.query<{ valid: boolean }>(
      `select (extensions.crypt($3::text, u.encrypted_password) = u.encrypted_password) as valid
       from bkcho.accounts a join auth.users u on u.id=a.id
       where a.id=$1 and a.password=$2 and lower(u.email)=lower(substr($2::text,10)||'@chat.local')
         and u.email_confirmed_at is not null and u.deleted_at is null
         and u.is_anonymous is false and u.is_sso_user is false
         and (u.banned_until is null or u.banned_until <= now())
         and u.encrypted_password like '$2a$%' and length(u.encrypted_password)=60
         and not exists(select 1 from auth.mfa_factors f where f.user_id=u.id and f.status='verified')`,
      [id, link, password],
    );
    return rows.length === 1 && rows[0].valid === true;
  } catch {
    // Don't propagate database parameters to logs or to the client.
    throw unavailable();
  }
}

// Credentials and GoTrue sessions never leave the server. Check the immutable
// Supabase subject, even when a member later edits their public handle.
export async function verifyPassword(a: Account | undefined, password: string, restore = true) {
  if (!a?.password?.startsWith('supabase:')) {
    const hash = await encode(password, a?.password?.split(':')[0]);
    return !!a?.password && same(hash, a.password);
  }
  const base = process.env.LEGACY_SUPABASE_URL,
    apikey = process.env.LEGACY_SUPABASE_KEY;
  if (!base || !apikey) throw new HttpError('Account service unavailable. Try again shortly.', 503);
  const response = await fetch(base + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
    headers: { apikey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: a.password.slice(9) + '@chat.local', password }),
  }).catch(() => {
    throw unavailable();
  });
  if (response.status === 402) return verifyImported(a.id, a.password, password);
  if (response.status === 429) throw new HttpError('Too many sign-ins. Try again later.', 429);
  if (!response.ok) {
    const issue = await response.json().catch(() => null);
    if (response.status === 400 && (!issue?.error_code || issue.error_code === 'invalid_credentials')) return false;
    if (['email_not_confirmed', 'user_banned', 'invalid_credentials'].includes(issue?.error_code)) return false;
    throw unavailable();
  }
  const session = await response.json();
  const valid =
    session.user?.id === a.id &&
    !!session.access_token &&
    !session.user.factors?.some((f: { status: string }) => f.status === 'verified');
  const headers = { apikey, Authorization: 'Bearer ' + session.access_token };
  after(async () => {
    try {
      if (valid && restore && !a.reason) await restoreMedia(a.id, base, headers);
    } catch {
      console.warn('Legacy media restore deferred');
    } finally {
      await fetch(base + '/auth/v1/logout?scope=local', {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(5000),
      }).catch(() => {});
    }
  });
  return valid;
}
async function restoreMedia(id: string, base: string, headers: Record<string, string>) {
  const files = await pool.query(
    `select f.* from bkcho.import_files f where not exists(select from bkcho.media where id=f.id)
 and (f.owner=$1 or exists(select from bkcho.history where viewer=$1 and attachment=f.id))`,
    [id],
  );
  await Promise.all(
    files.rows.map(async (f) => {
      const path = f.path.split('/').map(encodeURIComponent).join('/');
      const r = await fetch(base + '/storage/v1/object/authenticated/' + f.bucket + '/' + path, {
        headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok || r.headers.get('content-type')?.split(';')[0] !== 'image/webp') return;
      const bytes = Buffer.from(await r.arrayBuffer());
      if (bytes.length > 2500000 || bytes.toString('ascii', 8, 12) !== 'WEBP') return;
      const avatar = f.bucket === 'avatars';
      await pool.query(
        `insert into bkcho.media(id,owner,share,mime,bytes,created) values($1,$2,$3,'image/webp',$4,$5) on conflict do nothing`,
        [f.id, f.owner, avatar, bytes, Date.now()],
      );
      if (avatar) {
        await pool.query("update bkcho.accounts set pic=$1 where id=$2 and pic='/media/sunset.webp'", [
          '/api/media/' + f.id,
          id,
        ]);
        await retainAvatar(id, '/api/media/' + f.id);
      }
    }),
  );
}
