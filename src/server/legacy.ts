import { after } from 'next/server';
import { retainAvatar } from './images';
import { pool } from '@/db';
import { encode, same, HttpError, type Account } from './access';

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
  });
  if (response.status === 429) throw new HttpError('Too many sign-ins. Try again later.', 429);
  if (response.status >= 500) throw new HttpError('Sign-in temporarily unavailable.', 503);
  if (!response.ok) return false;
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
