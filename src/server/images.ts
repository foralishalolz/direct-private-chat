import { and, eq } from 'drizzle-orm';
import { db, pool } from '@/db';
import { media } from '@/db/schema';
import { HttpError } from './access';
import { real } from '@/lib/model';
export async function verifyClip(owner: string, url: string) {
  const id = url.slice('/api/media/'.length);
  if (!url.startsWith('/api/media/') || !real(id)) throw new HttpError('Invalid clip.');
  const file = await pool.query(
    "select 1 from bkcho.media where id=$1 and owner=$2 and peer is null and share and not once and mime in ('video/mp4','video/webm','video/quicktime')",
    [id, owner],
  );
  if (!file.rowCount) throw new HttpError('Choose your own video.');
}
export async function verifyPublicImage(owner: string, path: string) {
  const id = path.slice('/api/media/'.length);
  if (!path.startsWith('/api/media/') || !real(id)) throw new HttpError('Choose a photo.');
  const [file] = await db
    .select({ mime: media.mime })
    .from(media)
    .where(and(eq(media.id, id), eq(media.owner, owner), eq(media.share, true), eq(media.once, false)));
  if (!file?.mime.replace(/^avatar:/, '').startsWith('image/')) throw new HttpError('Choose your own uploaded photo.');
}

// Durable avatars use the same internal media tagging convention as Instants.
// Promote a pre-update upload only while it is still the owner's current picture.
export async function retainAvatar(owner: string, url: string) {
  const id = url.slice('/api/media/'.length);
  if (!url.startsWith('/api/media/') || !real(id)) return;
  await pool.query(
    `update bkcho.media m set mime='avatar:'||m.mime
  from bkcho.accounts a where a.id=$1 and a.pic=$2 and m.id=$3 and m.owner=a.id
  and m.share and not m.once and m.mime like 'image/%'`,
    [owner, url, id],
  );
}
