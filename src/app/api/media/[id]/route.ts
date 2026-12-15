import { visibleProfiles } from '@/server/visibility';
import { feed } from '@/server/social';
import { db } from '@/db';
import { accounts, conversations, media, moments } from '@/db/schema';
import { check, fail, HttpError, requireAccount } from '@/server/access';
import { and, eq, gt, or } from 'drizzle-orm';
import { real } from '@/lib/model';
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    check(req);
    const a = await requireAccount(),
      { id } = await context.params;
    if (!id || !real(id)) throw new HttpError('Not found.', 404);
    const [m] = await db.select().from(media).where(eq(media.id, id));
    if (
      !m ||
      ((m.mime.startsWith('image/') || m.mime.startsWith('instant:')) && m.created <= Date.now() - 86400000) ||
      m.mime.startsWith('partial:') ||
      (!m.share && m.peer !== a.id && m.owner !== a.id)
    )
      throw new HttpError('Not found.', 404);
    if (a.id !== m.owner) {
      const [owner] = await db
        .select({ pic: accounts.pic, blocked: accounts.blocked })
        .from(accounts)
        .where(eq(accounts.id, m.owner));
      if (!owner || owner.blocked.includes(a.id) || a.blocked.includes(m.owner)) throw new HttpError('Not found.', 404);
      if (owner.pic === '/api/media/' + id && (await visibleProfiles(a.id, [m.owner])).get(m.owner)?.pic !== owner.pic)
        throw new HttpError('Not found.', 404);
      if (!m.share && owner.pic !== '/api/media/' + id) {
        const [one, two] = [m.owner, a.id].sort();
        const [chat] = await db
          .select({ room: conversations.room })
          .from(conversations)
          .where(and(eq(conversations.a, one), eq(conversations.b, two)));
        if (!chat) throw new HttpError('Not found.', 404);
        if (!m.share) {
          const { bond, letters, cleared } = chat.room,
            src = '/api/media/' + id;
          const included = letters.some(
            (l) =>
              l.by === m.owner &&
              (!m.mime.startsWith('instant:') ||
                (l.kind === 'once' && l.onceType?.startsWith('instant') && !l.opened)) &&
              (l.url === src || l.captionUrl === src) &&
              l.at > (cleared?.[a.id] || 0) &&
              (!l.ephemeral || l.at > Date.now() - 86400000),
          );
          const activity =
            bond.active &&
            (bond.appearance?.wallpaper === src ||
              bond.party?.source === src ||
              bond.memories.some((v) => v.pic === src));
          if (!included && (!activity || m.once)) throw new HttpError('Media no longer available.', 404);
        }
      }
    }
    if (m.share && a.id !== m.owner) {
      const url = '/api/media/' + id;
      const [owner] = await db.select({ pic: accounts.pic }).from(accounts).where(eq(accounts.id, m.owner));
      if (owner?.pic !== url) {
        const visible = await feed(a);
        if (!visible.some((v) => v.post.pic === url)) throw new HttpError('Moment expired.', 404);
      }
    }
    const headers = new Headers({
      'Content-Type': m.mime.replace(/^instant:/, ''),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'none'",
    });
    if (m.once) {
      if (m.peer && a.id !== m.peer) throw new HttpError('Only the recipient can open this.', 403);
      const [claimed] = await db
        .update(media)
        .set({ claimed: true, bytes: Buffer.alloc(0) })
        .where(and(eq(media.id, id), eq(media.claimed, false)))
        .returning({ id: media.id });
      if (!claimed) throw new HttpError('Already opened.', 410);
    } else {
      headers.set('Accept-Ranges', 'bytes');
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
      if (range) {
        const start = Number(range[1]),
          end = Math.min(m.bytes.length - 1, range[2] ? Number(range[2]) : m.bytes.length - 1);
        if (start > end) return new Response(null, { status: 416 });
        headers.set('Content-Range', `bytes ${start}-${end}/${m.bytes.length}`);
        headers.set('Content-Length', String(end - start + 1));
        return new Response(new Blob([new Uint8Array(m.bytes.subarray(start, end + 1))]).stream(), {
          status: 206,
          headers,
        });
      }
    }
    headers.set('Content-Length', String(m.bytes.length));
    // Stream large responses so range-capable players can start immediately.
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < m.bytes.length; i += 65536) controller.enqueue(m.bytes.subarray(i, i + 65536));
        controller.close();
      },
    });
    return new Response(body, { headers });
  } catch (e) {
    return fail(e);
  }
}
