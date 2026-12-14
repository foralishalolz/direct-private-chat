import { pool } from '@/db';
import { check, fail, requireAccount, HttpError } from '@/server/access';
import { real } from '@/lib/model';

const allowed = `from bkcho.history h
join bkcho.accounts a on a.id=h.viewer
join bkcho.accounts s on s.id=h.sender
left join bkcho.accounts p on p.id=h.peer
left join bkcho.conversations c on c.a=least(h.viewer,h.peer) and c.b=greatest(h.viewer,h.peer)
where h.viewer=$1 and not (a.blocked ? s.id::text or s.blocked ? a.id::text)
and (h.peer is null or (p.id is not null and c.a is not null and not (a.blocked ? p.id::text or p.blocked ? a.id::text)
and h.stamp>coalesce((c.room->'cleared'->>a.id::text)::bigint,0)))`;
export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount();
    const params = new URL(req.url).searchParams,
      thread = params.get('thread'),
      file = params.get('file'),
      q = params.get('q')?.trim().slice(0, 100) || '';
    const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
    if (file) {
      if (!real(file)) throw new HttpError('Not found', 404);
      const r = await pool.query(
        `select (select bytes from bkcho.media where id=h.attachment and owner=h.sender and mime='image/webp' and created>extract(epoch from now())*1000-86400000) image ${allowed} and h.attachment=$2 limit 1`,
        [a.id, file],
      );
      if (!r.rows[0]?.image) throw new HttpError('Not found', 404);
      return new Response(r.rows[0].image, { headers: { ...headers, 'Content-Type': 'image/webp' } });
    }
    if (params.has('search') && q) {
      const hits = await pool.query(
        `select h.thread,h.peer,h.message id,h.body,h.stamp::float8 stamp,coalesce(p.name,h.title) title ${allowed}
       and ($2::uuid is null or h.peer=$2) and strpos(lower(h.body),lower($3))>0 order by stamp desc limit 60`,
        [a.id, params.get('peer') || null, q],
      );
      return Response.json(hits.rows, { headers });
    }
    if (!thread) {
      const result = await pool.query(
        `select h.thread,h.peer,coalesce(p.name,h.title) title,max(h.stamp)::float8 stamp,count(*)::int total ${allowed}
   group by h.thread,h.peer,p.name,h.title order by max(h.stamp) desc`,
        [a.id],
      );
      return Response.json(result.rows, { headers });
    }
    if (!real(thread)) throw new HttpError('Invalid conversation');
    if (params.has('after')) {
      const after = params.get('after');
      if (!after || !real(after)) throw new HttpError('Invalid page');
      const r = await pool.query(
        `select h.message id,h.sender,s.name,h.body,h.stamp::float8 stamp,
      (select id from bkcho.media where id=h.attachment and owner=h.sender) image ${allowed} and h.thread=$2 and (h.stamp,h.message)>(select stamp,message from bkcho.history where viewer=$1 and thread=$2 and message=$3) order by h.stamp,h.message limit 51`,
        [a.id, thread, after],
      );
      return Response.json({ messages: r.rows.slice(0, 50), more: r.rows.length > 50 }, { headers });
    }
    if (params.has('around')) {
      if (!real(params.get('around') || '')) throw new HttpError('Invalid message');
      const r = await pool.query(
        `select h.message id,h.sender,s.name,h.body,h.stamp::float8 stamp,
      (select id from bkcho.media where id=h.attachment and owner=h.sender) image ${allowed} and h.thread=$2 and (h.stamp,h.message)<=(select stamp,message from bkcho.history where viewer=$1 and thread=$2 and message=$3) order by h.stamp desc,h.message desc limit 51`,
        [a.id, thread, params.get('around')],
      );
      return Response.json({ messages: r.rows.slice(0, 50), more: r.rows.length > 50 }, { headers });
    }
    const before = params.get('before') || null;
    if (before && !real(before)) throw new HttpError('Invalid page');
    const result = await pool.query(
      `select h.message id, h.sender, s.name,h.body,h.stamp::float8 stamp,
  (select id from bkcho.media where id=h.attachment and owner=h.sender) image ${allowed}
  and h.thread=$2 and ($3::uuid is null or (h.stamp,h.message)<(select stamp,message from bkcho.history where viewer=$1 and thread=$2 and message=$3))
  and strpos(lower(h.body),lower($4))>0 order by h.stamp desc,h.message desc limit 51`,
      [a.id, thread, before, q],
    );
    return Response.json({ messages: result.rows.slice(0, 50), more: result.rows.length > 50 }, { headers });
  } catch (e) {
    return fail(e);
  }
}
