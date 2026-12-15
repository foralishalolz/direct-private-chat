import { db, pool } from '@/db';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { assertScope, HttpError, type Account } from './access';
import type { Follow, FollowOp } from '@/lib/model';
import { dayMs, type Moment } from '@/lib/model';
export const friendSQL = `exists(select 1 from bkcho.edges e where e.person=$1 and e.friend=p.id)`;
export const mutualSQL = `exists(select 1 from bkcho.edges e join bkcho.edges f on e.friend=f.person join bkcho.accounts middle on middle.id=e.friend
where e.person=$1 and f.friend=p.id and not(middle.blocked ? $1::uuid::text or middle.blocked ? p.id::text or p.blocked ? middle.id::text or a.blocked ? middle.id::text))`;
export async function feed(a: Account, id?: string) {
  const r = await pool.query(
    `select m.post,p.name,p.username,'' as pic,p.id from bkcho.moments m join bkcho.accounts p on p.id=m.owner join bkcho.accounts a on a.id=$1
 where (m.created>$2 or m.highlighted) and ($3::uuid is null or m.id=$3)
 and (p.id=a.id or (not p.banned and not(p.blocked ? a.id::text or a.blocked ? p.id::text)
 and ((${friendSQL} and (m.post->>'audience' is distinct from 'close' or p.desk->'closeFriends' ? $1::uuid::text)) or (p.desk->>'privateAccount' is distinct from 'true' and
 (m.post->>'audience'='mutual' and ${mutualSQL} or m.post->>'audience'='public' and m.post->>'story'='true' and m.created>$2)))))
 order by m.created desc limit 120`,
    [a.id, Date.now() - dayMs, id || null],
  );
  return r.rows as { post: Moment; id: string; username: string; name: string; pic: string }[];
}

export const followOps = z.enum([
  'follow',
  'acceptFollow',
  'declineFollow',
  'cancelFollow',
  'unfollow',
  'removeFollower',
]);

export async function followList(a: Account): Promise<Follow[]> {
  const result = await pool.query<Follow>(
    `select f.accepted, f.follower=$1 as outgoing,
      json_build_object('id',p.id,'name',p.name,'username',p.username,'pic','','bio',p.bio,
      'privateAccount', coalesce(p.desk->>'privateAccount'='true',false)) as person
     from bkcho.follows f join bkcho.accounts p on p.id=case when f.follower=$1 then f.target else f.follower end
     where $1 in(f.follower,f.target) and p.username is not null and not p.banned
     and (p.reason is null or p.until<$3) and not (p.blocked ? $1::uuid::text) and not p.id=any($2::uuid[])
     order by f.requested_at desc, f.follower, f.target`,
    [a.id, a.blocked, Date.now()],
  );
  return result.rows;
}

export async function changeFollow(a: Account, peer: string, op: FollowOp) {
  if (peer === a.id) throw new HttpError('Choose someone else.');
  if (op === 'follow' || op === 'acceptFollow') assertScope(a, 'Messages');
  if (op === 'follow') assertScope(a, 'Discovery');
  await db.transaction(async (tx) => {
    // Serialize with blockUser. A block in either direction removes both edges.
    const pair = await tx.execute(sql`
      select id,blocked,username,banned,reason,until,restriction from bkcho.accounts
      where id in (${a.id},${peer}) order by id for update`);
    const other = pair.rows.find((p) => p.id === peer);
    if (
      pair.rows.length !== 2 ||
      !other?.username ||
      pair.rows.some(
        (p) =>
          (p.blocked as string[]).includes(p.id === peer ? a.id : peer) ||
          p.banned ||
          (p.reason && (!p.until || Number(p.until) > Date.now())),
      )
    )
      throw new HttpError('Account unavailable.', 403);
    if (op === 'follow') {
      assertScope({ restriction: other.restriction as Account['restriction'] }, 'Discovery');
      await tx.execute(sql`insert into bkcho.follows(follower,target) values(${a.id},${peer}) on conflict do nothing`);
      return;
    }
    const incoming = op === 'acceptFollow' || op === 'declineFollow' || op === 'removeFollower';
    const [follower, target] = incoming ? [peer, a.id] : [a.id, peer];
    const result =
      op === 'acceptFollow'
        ? await tx.execute(
            sql`update bkcho.follows set accepted=true where follower=${follower} and target=${target} and not accepted`,
          )
        : await tx.execute(sql`delete from bkcho.follows where follower=${follower} and target=${target}
          and accepted=${op === 'unfollow' || op === 'removeFollower'}`);
    if (!result.rowCount) throw new HttpError('This request has changed. Refresh and try again.', 409);
  });
}
