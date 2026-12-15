import { fonts, typefaces, screenEffects, bubbleEffects } from '@/lib/model';
import { pool } from '@/db';
import { check, fail, requireAccount, HttpError, assertScope } from '@/server/access';
import { eligible } from '@/server/live';
import { emit } from '@/server/events';
import { valid } from '@/server/validation';
import { z } from 'zod';
export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount();
    const r = await pool.query(
      `select n.id,n.owner,n.peer,n.kind,n.body,n.version,n.due::float8,n.changed::float8,n.image,n.options->'voice' as voice from bkcho.plans n where owner=$1 or (peer=$1 and kind='live' and not owner=any($2::uuid[]) and not exists(select from bkcho.accounts where id=n.owner and blocked ? $1::uuid::text)) order by changed desc limit 200`,
      [a.id, a.blocked],
    );
    return Response.json(r.rows, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    check(req, 35000);
    const a = await requireAccount(),
      b = await req.json();
    if (b.op === 'delete') {
      const result = await pool.query('delete from bkcho.plans where id=$1 and owner=$2 returning peer,kind', [
        valid(z.uuid(), b.id),
        a.id,
      ]);
      const x = result.rows[0];
      if (x?.kind === 'live') await emit(x.peer, { type: 'notes', by: a.id });
      return Response.json({ ok: true });
    }
    const kind = valid(z.enum(['live', 'note', 'capsule', 'later']), b.kind);
    const body = valid(z.string().max(kind === 'later' ? 5000 : 4900), b.body).trim();
    const options =
      kind === 'later'
        ? valid(
            z.object({
              reply: z.uuid().optional(),
              style: z.enum(fonts).optional(),
              font: z.enum(typefaces).optional(),
              fx: z.enum([...bubbleEffects, ...screenEffects]).optional(),
              voice: z.number().min(0).max(2000).optional(),
            }),
            b.options ?? {},
          )
        : null;
    const peer = kind === 'note' ? null : valid(z.uuid(), b.peer);
    const timed = kind === 'later' || kind === 'capsule';
    if (peer) {
      assertScope(a, 'Messages');
      await eligible(a, peer);
    }
    const due = timed
      ? valid(
          z
            .number()
            .int()
            .min(Date.now() + 1000)
            .max(Date.now() + 31536000000),
          b.due,
        )
      : null;
    const image = timed && b.image ? valid(z.uuid(), b.image) : null;
    if (options?.voice != null && (!image || body)) throw new HttpError('Choose a voice note.');
    if (!image && !body) throw new HttpError('Add a photo or write something first.');
    if (image) {
      const result = await pool.query(
        `select id from bkcho.media where id=$1 and owner=$2 and peer=$3 and not share and not once and mime like $5 and created>$4`,
        [image, a.id, peer, Date.now() - 86400000, options?.voice != null ? 'audio/%' : 'image/%'],
      );
      if (!result.rowCount) throw new HttpError('Choose an available attachment.');
    }
    const result =
      b.id && !timed
        ? await pool.query(
            `update bkcho.plans set body=$1,version=version+1,changed=$2 where id=$3 and version=$4 and kind=$5 and (owner=$6 or (kind='live' and peer=$6)) and (kind='note' or (owner=$6 and peer=$7) or (owner=$7 and peer=$6)) returning id,version`,
            [body, Date.now(), valid(z.uuid(), b.id), valid(z.number().int(), b.version), kind, a.id, peer],
          )
        : await pool.query(
            `insert into bkcho.plans(owner,peer,kind,body,image,due,changed,options) values($1,$2,$3,$4,$5,$6,$7,$8) returning id,version`,
            [a.id, peer, kind, body, image, due, Date.now(), options],
          );
    if (!result.rowCount) throw new HttpError('This note changed. Reopen the latest version before saving.', 409);
    if (kind === 'live' && peer) await emit(peer, { type: 'notes', by: a.id });
    return Response.json(result.rows[0]);
  } catch (e) {
    return fail(e);
  }
}
