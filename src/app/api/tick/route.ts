import { pool } from '@/db';
import { after } from 'next/server';
import { refresh } from '@/server/events';
import { notifyDevices } from '@/server/push';
import { blankRoom, type Room } from '@/lib/model';
import { apply } from '@/lib/room';
export async function POST(req: Request) {
  const key = req.headers.get('x-job-key');
  if (!key || !(await pool.query('select from bkcho.job_key where token=$1', [key])).rowCount)
    return new Response(null, { status: 403 });
  const client = await pool.connect();
  const delivered: { peer: string; owner: string; messageId: string }[] = [];
  try {
    await client.query('begin');
    const plans = await client.query(
      `select * from bkcho.plans where due<=$1 order by due limit 60 for update skip locked`,
      [Date.now()],
    );
    for (const plan of plans.rows) {
      const { peer, owner, body, image, kind, id } = plan;
      const ready = await client.query(
        `select from bkcho.accounts a,bkcho.accounts b where a.id=$1 and b.id=$2 and not a.blocked ? b.id::text and not b.blocked ? a.id::text
 and not a.banned and not b.banned and (a.reason is null or a.until<$3) and (b.reason is null or b.until<$3)
 and not (coalesce(a.restriction->'scopes' ? 'Messages',false) and coalesce((a.restriction->>'until')::bigint,9223372036854775807)>$3)
 and (b.desk->>'privateAccount' is distinct from 'true' or exists(select from bkcho.edges where person=a.id and friend=b.id))`,
        [owner, peer, Date.now()],
      );
      if (!ready.rowCount) {
        await client.query(
          "update bkcho.plans set kind='note',peer=null,due=null,image=null,body='Not sent · '||body where id=$1",
          [id],
        );
        continue;
      }
      const [one, two] = [peer, owner].sort(),
        now = Date.now();
      await client.query(
        'insert into bkcho.conversations(a,b,room,changed) values($1,$2,$3,$4) on conflict do nothing',
        [one, two, blankRoom(), now],
      );
      const room: Room = (
        await client.query('select room from bkcho.conversations where a=$1 and b=$2 for update', [one, two])
      ).rows[0].room;
      const intro = kind === 'capsule' ? '🎁 Time capsule' : '';
      if (body || intro)
        apply(
          room,
          {
            op: 'send',
            message: {
              id,
              by: owner,
              style: plan.options?.style,
              font: plan.options?.font,
              fx: plan.options?.fx,
              reply: plan.options?.reply,
              text: [intro, body].filter(Boolean).join('\n'),
              at: now,
            },
          },
          owner,
          peer,
          now,
          true,
        );
      if (image) {
        await client.query('update bkcho.media set created=$1 where id=$2 and owner=$3', [now, image, owner]);
        apply(
          room,
          {
            op: 'send',
            message: {
              id: crypto.randomUUID(),
              by: owner,
              kind: plan.options?.voice != null ? 'audio' : 'photo',
              duration: plan.options?.voice,
              reply: body ? undefined : plan.options?.reply,
              url: '/api/media/' + image,
              text: plan.options?.voice != null ? 'Voice message' : 'Photo',
              at: now,
            },
          },
          owner,
          peer,
          now,
          true,
        );
      }
      await client.query('update bkcho.conversations set room=$3,changed=$4 where a=$1 and b=$2', [
        one,
        two,
        room,
        now,
      ]);
      await client.query('delete from bkcho.plans where id=$1', [id]);
      delivered.push({ peer, owner, messageId: room.letters.at(-1)!.id });
    }
    await client.query('commit');
  } catch {
    await client.query('rollback');
    return new Response(null, { status: 500 });
  } finally {
    client.release();
  }
  await Promise.allSettled(delivered.flatMap(({ owner, peer }) => [refresh(peer, owner), refresh(owner, peer)]));
  after(async () => {
    await Promise.allSettled(
      delivered.map(({ owner, peer, messageId }) => notifyDevices(peer, { messageId, kind: 'message', category: 'Messages', from: owner })),
    );
  });
  return Response.json({ sent: delivered.length });
}
