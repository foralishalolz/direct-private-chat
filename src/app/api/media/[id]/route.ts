import { retainAvatar } from '@/server/images';
import { visibleProfiles } from '@/server/visibility';
import { feed } from '@/server/social';
import { db, pool } from '@/db';
import { media } from '@/db/schema';
import { check, fail, HttpError, requireAccount } from '@/server/access';
import { and, eq } from 'drizzle-orm';
import { real } from '@/lib/model';
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    check(req);
    const a = await requireAccount(),
      { id } = await context.params;
    if (!id || !real(id)) throw new HttpError('Not found.', 404);
    // Filter in PostgreSQL. Pull only the file and access flags over the wire,
    // never the complete conversation, drawing or list of memories.
    const url = '/api/media/' + id;
    const {
      rows: [m],
    } = await pool.query<{
      owner: string;
      peer: string | null;
      profile: boolean;
      share: boolean;
      once: boolean;
      mime: string;
      bytes: Buffer;
    }>(
      `select m.owner, m.peer, a.pic=$3 as profile, m.share, m.once, m.mime, m.bytes
        from bkcho.media m join bkcho.accounts a on a.id=m.owner
        where m.id=$1 and m.mime not like 'partial:%'
          and (not m.once or not $5::boolean)
          and ((m.mime not like 'image/%' and m.mime not like 'instant:%') or m.created>$4 or (a.pic=$3 and m.share and not m.once)
          or (m.share and not m.once and exists (select 1 from bkcho.moments h where h.owner=m.owner and h.post->>'pic'=$3 and (h.highlighted or h.created>$4))))
          and (m.owner=$2::uuid or (
            m.mime like 'group:video/%' and not(a.blocked ? $2::text) and not a.banned and exists(
              select 1 from bkcho.chat_posts t join bkcho.chat_members gm on gm.gid=t.gid and gm.person=$2::uuid and gm.role!='invited'
              where t.gid=m.peer and t.author=m.owner and t.body='[bc-video:'||m.id::text||']'
            )
          ) or (m.mime not like 'group:%' and (
            (m.peer=$2::uuid or m.share) and not (a.blocked ? $2::text)
            and (m.share or a.pic=$3 or exists (
              select 1 from bkcho.conversations c
                where c.a=least(m.owner,$2::uuid) and c.b=greatest(m.owner,$2::uuid)
                and (
                  exists (select 1 from jsonb_array_elements(c.room->'letters') l
                    where l->>'by'=m.owner::text and (l->>'url'=$3 or l->>'captionUrl'=$3)
                      and (l->>'at')::bigint>coalesce((c.room->'cleared'->>$2::text)::bigint,0)
                      and (coalesce(l->>'ephemeral','false')!='true' or (l->>'at')::bigint>$4)
                      and (m.mime not like 'instant:%' or (l->>'kind'='once' and l->>'onceType' like 'instant%'
                        and coalesce(l->>'opened','false')!='true')))
                  or (not m.once and c.room->'bond'->>'active'='true' and (
                    c.room#>>'{bond,appearance,wallpaper}'=$3 or c.room#>>'{bond,party,source}'=$3
                    or exists(select 1 from jsonb_array_elements(c.room#>'{bond,memories}') v where v->>'pic'=$3)
                  ))
                )
            ))
          )))`,
      [id, a.id, url, Date.now() - 86400000, req.headers.get('x-bitchat-media') === 'regular'],
    );
    if (!m || (m.owner !== a.id && a.blocked.includes(m.owner))) throw new HttpError('Not found.', 404);
    if (a.id !== m.owner) {
      if (m.profile) {
        if ((await visibleProfiles(a.id, [m.owner])).get(m.owner)?.pic !== url) throw new HttpError('Not found.', 404);
      } else if (
        m.share &&
        !(await feed(a)).some((v) => v.id === m.owner && (v.post.pic === url || v.post.video === url))
      )
        throw new HttpError('Moment expired.', 404);
    }
    if (m.profile && m.mime.startsWith('image/')) await retainAvatar(m.owner, url).catch(() => {});
    const headers = new Headers({
      'Content-Type': m.mime.replace(/^(?:instant|avatar|group):/, ''),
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
