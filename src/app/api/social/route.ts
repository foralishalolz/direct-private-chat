import { protectProfiles } from '@/server/visibility';
import { pool } from '@/db';
import { requireAccount, fail, check, HttpError, assertScope } from '@/server/access';
import { emit, refresh } from '@/server/events';
import { eligible } from '@/server/live';
import { changeFollow, followOps } from '@/server/social';
import { valid } from '@/server/validation';
import { z } from 'zod';
export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount();
    const result = await pool.query(
      `select p.id,p.name,p.username,'' as pic,f.accepted, f.sender=$1 outgoing from bkcho.friends f join bkcho.accounts p on p.id=case when sender=$1 then recipient else sender end where $1 in(sender,recipient) and not p.blocked ? $1::uuid::text and not p.id=any($2::uuid[])`,
      [a.id, a.blocked],
    );
    return Response.json(await protectProfiles(a.id, result.rows), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    check(req, 10000);
    const a = await requireAccount(),
      b = await req.json();
    if (b.op === 'presence') {
      const activity = valid(z.enum(['Online', 'Playing', 'On a call', 'Away']), b.activity);
      await pool.query('update bkcho.accounts set active_ms=$2, activity=$3 where id=$1', [a.id, Date.now(), activity]);
    } else {
      const peer = valid(z.uuid(), b.peer);
      const follow = followOps.safeParse(b.op);
      if (follow.success) {
        await changeFollow(a, peer, follow.data);
        await Promise.all([refresh(peer, a.id), refresh(a.id, peer)]);
      } else if (b.op === 'sealed') {
        assertScope(a, 'Messages');
        await eligible(a, peer);
        const packet = valid(z.string().regex(/^[A-Za-z0-9+/=]{40,6100}$/), b.packet);
        await emit(peer, { type: 'sealed', by: a.id, packet });
      } else if (b.op === 'invite' || b.op === 'accept' || b.op === 'remove') {
        assertScope(a, 'Messages');
        const row = await pool.query(
          'select id from bkcho.accounts where id=$1 and username is not null and not banned and not blocked ? $2::text',
          [peer, a.id],
        );
        if (!row.rowCount || peer === a.id || a.blocked.includes(peer)) throw new HttpError('User unavailable');
        if (b.op === 'invite')
          await pool.query('insert into bkcho.friends(sender,recipient) values($1,$2) on conflict do nothing', [
            a.id,
            peer,
          ]);
        else if (b.op === 'accept')
          await pool.query('update bkcho.friends set accepted=true where sender=$1 and recipient=$2', [peer, a.id]);
        else
          await pool.query(
            'delete from bkcho.friends where (sender=$1 and recipient=$2) or (sender=$2 and recipient=$1)',
            [a.id, peer],
          );
        await refresh(peer, a.id);
      } else throw new HttpError('Invalid action');
    }
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
