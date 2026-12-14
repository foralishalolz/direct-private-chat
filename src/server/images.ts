import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { media } from '@/db/schema';
import { HttpError } from './access';
import { real, pictures } from '@/lib/model';
import { friends, guest } from '@/lib/seed';

const bundled = new Set([...pictures, guest().pic, ...friends.map((p) => p.pic)]);
export async function verifyPublicImage(owner: string, path: string) {
  if (bundled.has(path)) return;
  const id = path.slice('/api/media/'.length);
  if (!path.startsWith('/api/media/') || !real(id)) throw new HttpError('Choose a photo.');
  const [file] = await db
    .select({ mime: media.mime })
    .from(media)
    .where(and(eq(media.id, id), eq(media.owner, owner), eq(media.share, true), eq(media.once, false)));
  if (!file?.mime.startsWith('image/')) throw new HttpError('Choose your own uploaded photo.');
}
