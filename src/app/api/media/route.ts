import { and, eq, like, lt, sql } from 'drizzle-orm';
import { db, pool } from '@/db';
import { media } from '@/db/schema';
import { check, fail, HttpError, requireAccount, assertScope } from '@/server/access';
import { eligible } from '@/server/live';
import { real } from '@/lib/model';

const maxSize = 20 * 1024 * 1024;
export async function POST(req: Request) {
  try {
    check(req, maxSize);
    const a = await requireAccount();
    const query = new URL(req.url).searchParams,
      peer = query.get('peer'),
      group = query.get('group');
    let mime = req.headers.get('content-type')?.split(';')[0] || '';
    if (
      !(mime === 'text/plain' && query.has('once') && peer && real(peer) && !query.has('total')) &&
      !/^(image\/(jpeg|png|webp)|audio\/(mpeg|ogg|webm|mp4|wav|x-m4a)|video\/(mp4|webm|quicktime))$/.test(mime)
    )
      throw new HttpError('Unsupported media format.');
    if (peer && real(peer)) {
      assertScope(a, 'Messages');
      await eligible(a, peer);
    }
    if (group) {
      if (
        !real(group) ||
        peer ||
        query.has('once') ||
        query.has('share') ||
        query.has('instant') ||
        !mime.startsWith('video/')
      )
        throw new HttpError('Invalid group video.');
      assertScope(a, 'Messages');
      const allowed = await pool.query(
        "select 1 from bkcho.chat_members m join bkcho.chat_groups g on g.id=m.gid where m.gid=$1 and m.person=$2 and m.role!='invited' and (not g.announcements or m.role in ('admin','owner'))",
        [group, a.id],
      );
      if (!allowed.rowCount) throw new HttpError('Group unavailable.', 403);
      mime = 'group:' + mime;
    }
    const destination = group || (peer && real(peer) ? peer : null);
    const bytes = Buffer.from(await req.arrayBuffer());
    if (query.has('instant')) {
      if (
        !peer ||
        !real(peer) ||
        !query.has('once') ||
        query.has('share') ||
        !['image/jpeg', 'video/webm', 'video/mp4'].includes(mime)
      )
        throw new HttpError('Invalid Instant.');
      if (
        (!query.has('total') || !query.get('upload')) &&
        !(mime === 'image/jpeg'
          ? bytes[0] === 255 && bytes[1] === 216
          : mime === 'video/mp4'
            ? bytes.toString('ascii', 4, 8) === 'ftyp'
            : bytes.subarray(0, 4).toString('hex') === '1a45dfa3')
      )
        throw new HttpError('Invalid capture.');
      mime = 'instant:' + mime;
    }
    if (mime === 'text/plain' && (bytes.length > 20000 || bytes.toString().length > 5000))
      throw new HttpError('Message too long.');
    if (!bytes.length || bytes.length > maxSize) throw new HttpError('Choose a file smaller than 20 MB.');
    if (query.has('share')) {
      if (peer || group || query.has('once') || (!mime.startsWith('image/') && !mime.startsWith('video/')))
        throw new HttpError('Invalid shared media.');
      if (mime.startsWith('video/')) {
        assertScope(a, 'Moments');
        if (
          !(query.has('total') && query.get('upload')) &&
          !(mime === 'video/webm'
            ? bytes.subarray(0, 4).toString('hex') === '1a45dfa3'
            : bytes.toString('ascii', 4, 8) === 'ftyp')
        )
          throw new HttpError('Invalid video.');
      }
    }
    if (query.has('total')) {
      const total = Number(query.get('total')),
        offset = Number(query.get('offset')),
        upload = query.get('upload');
      const end = offset + bytes.length;
      if (
        !Number.isSafeInteger(total) ||
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        end > total ||
        total > maxSize ||
        bytes.length > 3 * 1024 * 1024 ||
        (!upload && offset !== 0)
      )
        throw new HttpError('Invalid upload range.');
      const pending = 'partial:' + total + ':' + mime;
      const nextMime = end === total ? mime : pending;
      if (!upload) {
        await db.delete(media).where(and(like(media.mime, 'partial:%'), lt(media.created, Date.now() - 3600000)));
        const [part] = await db
          .insert(media)
          .values({
            owner: a.id,
            peer: destination,
            share: query.has('share'),
            once: query.has('once'),
            mime: nextMime,
            bytes,
            created: Date.now(),
          })
          .returning({ id: media.id });
        return Response.json(part);
      }
      if (!real(upload)) throw new HttpError('Invalid upload.');
      const [part] = await db
        .update(media)
        .set({ bytes: sql`${media.bytes} || ${bytes}::bytea`, mime: nextMime })
        .where(
          and(
            eq(media.id, upload),
            eq(media.owner, a.id),
            eq(media.mime, pending),
            eq(media.once, query.has('once')),
            eq(media.share, query.has('share')),
            sql`${media.peer} is not distinct from ${destination}::uuid`,
            sql`octet_length(${media.bytes})=${offset}`,
          ),
        )
        .returning({ id: media.id });
      if (!part) throw new HttpError('Upload expired or out of order.', 409);
      return Response.json(part);
    }
    const [m] = await db
      .insert(media)
      .values({
        owner: a.id,
        bytes,
        mime,
        peer: destination,
        share: query.has('share'),
        once: query.has('once'),
        created: Date.now(),
      })
      .returning({ id: media.id });
    return Response.json({ url: '/api/media/' + m.id });
  } catch (e) {
    return fail(e);
  }
}
