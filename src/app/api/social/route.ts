import { protectProfiles } from '@/server/visibility';
import { pool, db } from '@/db';
import { requireAccount, fail, check, HttpError, assertScope } from '@/server/access';
import { emit, refresh } from '@/server/events';
import { eligible } from '@/server/live';

import { valid } from '@/server/validation';
import { sql } from 'drizzle-orm';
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
      const tab = valid(z.uuid(), b.tab ?? a.id);
      if (b.owner && b.owner !== a.id) throw new HttpError('Session changed.', 403);
      const peer = valid(z.uuid().nullish(), b.peer);
      const at = Date.now();
      // An away tab must not hide another visible phone or desktop.
      await db.transaction(async (tx) => {
        await tx.execute(sql`select id from bkcho.accounts where id=${a.id} for update`);
        // Reuse the short-lived signal inbox. Self-addressed view signals
        // expire with signaling and are never routed to a call or another account.
        await tx.execute(
          sql`delete from bkcho.call_signals where "to"=${a.id} and "from"=${a.id} and "call"=${tab} and type='view'`,
        );
        if (activity !== 'Away')
          await tx.execute(sql`insert into bkcho.call_signals("to","from","call",at,type,data)
          values(${a.id},${a.id},${tab},${at},'view',${JSON.stringify({ activity, peer: peer ?? null })})`);
        await tx.execute(sql`with changed as (
         update bkcho.accounts set active_ms=${at}, activity=coalesce((select data::jsonb->>'activity' from bkcho.call_signals
         where "to"=${a.id} and "from"=${a.id} and type='view' and at>${at - 32000} order by at desc limit 1),'Away')
         where id=${a.id} returning id,active_ms,activity,desk,blocked)
         select pg_notify('bitchat_events',json_build_object('to',p.id,'event',
         json_build_object('type','presence','by',u.id,'at',u.active_ms,'activity',u.activity))::text)
         from changed u join bkcho.edges e on e.friend=u.id join bkcho.accounts p on p.id=e.person
         where coalesce(u.desk->>'presence','true')!='false' and not(p.blocked ? u.id::text) and not(u.blocked ? p.id::text)`);
      });
    } else {
      const peer = valid(z.uuid(), b.peer);
      if (b.op === 'sealed') {
        assertScope(a, 'Messages');
        await eligible(a, peer);
        const packet = valid(z.string().regex(/^[A-Za-z0-9+/=]{40,6100}$/), b.packet);
        await emit(peer, { type: 'sealed', by: a.id, packet });
      } else if (b.op === 'invite' || b.op === 'accept' || b.op === 'remove') {
        if (b.op !== 'remove') assertScope(a, 'Messages');
        if (b.op === 'invite') assertScope(a, 'Discovery');
        if (peer === a.id) throw new HttpError('Choose someone else.');
        await db.transaction(async (tx) => {
          const pair = await tx.execute(
            sql`select id,blocked,username,banned,reason,until,restriction from bkcho.accounts where id in (${peer},${a.id}) order by id for update`,
          );
          const p = pair.rows.find((v) => v.id === peer),
            me = pair.rows.find((v) => v.id === a.id);
          if (
            !p?.username ||
            !me ||
            p.banned ||
            (p.reason && (!p.until || Number(p.until) > Date.now())) ||
            (p.blocked as string[]).includes(a.id) ||
            (me.blocked as string[]).includes(peer)
          )
            throw new HttpError('User unavailable', 403);
          if (b.op === 'invite') {
            const restriction = p.restriction as { scopes: string[]; until?: number } | undefined;
            if (restriction?.scopes.includes('Discovery') && (!restriction.until || restriction.until > Date.now()))
              throw new HttpError('User unavailable', 403);
            const r = await tx.execute(
              sql`insert into bkcho.friends(sender,recipient) values(${a.id},${peer}) on conflict do nothing`,
            );
            if (!r.rowCount) throw new HttpError('Check your current requests.', 409);
          } else if (b.op === 'accept') {
            const r = await tx.execute(
              sql`update bkcho.friends set accepted=true where sender=${peer} and recipient=${a.id} and not accepted`,
            );
            if (!r.rowCount) throw new HttpError('Request unavailable.', 409);
          } else
            await tx.execute(
              sql`delete from bkcho.friends where ${a.id} in(sender,recipient) and ${peer} in(sender,recipient)`,
            );
        });
        await Promise.all([refresh(peer, a.id), refresh(a.id, peer)]);
      } else throw new HttpError('Invalid action');
    }
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
