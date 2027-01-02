import { pool } from '@/db';

import { type Account } from './access';
import type { Friendship } from '@/lib/model';
import { dayMs, type Moment } from '@/lib/model';
export const friendSQL = `exists(select 1 from bkcho.edges e where e.person=$1 and e.friend=p.id)`;
export const mutualSQL = `exists(select 1 from bkcho.edges e join bkcho.edges f on e.friend=f.person join bkcho.accounts middle on middle.id=e.friend
where e.person=$1 and f.friend=p.id and not(middle.blocked ? $1::uuid::text or middle.blocked ? p.id::text or p.blocked ? middle.id::text or a.blocked ? middle.id::text))`;
export async function feed(a: Account, id?: string) {
  const r = await pool.query(
    `with visible as (
    select m.created,m.highlighted,m.post,p.name,p.username,'' as pic,p.id from bkcho.moments m join bkcho.accounts p on p.id=m.owner join bkcho.accounts a on a.id=$1
 where (m.created>$2 or m.highlighted) and ($3::uuid is null or m.id=$3)
 and (p.id=a.id or (not p.banned and not(p.blocked ? a.id::text or a.blocked ? p.id::text)
 and ((${friendSQL} and (m.post->>'audience' is distinct from 'close' or p.desk->'closeFriends' ? $1::uuid::text)) or (p.desk->>'privateAccount' is distinct from 'true' and
 (m.post->>'audience'='mutual' and ${mutualSQL} or m.post->>'audience'='public' and m.post->>'story'='true' and m.created>$2)))))
 )
 select * from (select * from visible where not highlighted order by created desc limit 120) recent
 union all select * from visible where highlighted
 order by created desc`,
    [a.id, Date.now() - dayMs, id || null],
  );
  return r.rows as { post: Moment; id: string; username: string; name: string; pic: string }[];
}

export async function friendshipList(a: Account): Promise<Friendship[]> {
  return (
    await pool.query<Friendship>(
      `select f.accepted, f.sender=$1 outgoing,
 json_build_object('id',p.id,'name',p.name,'username',p.username,'pic','','bio',p.bio,'friend',f.accepted,
 'privateAccount',coalesce(p.desk->>'privateAccount'='true',false)) as person
 from bkcho.friends f join bkcho.accounts p on p.id=case when f.sender=$1 then f.recipient else f.sender end
 where $1 in(f.sender,f.recipient) and p.username is not null and not p.banned and (p.reason is null or p.until<$3)
 and not (p.blocked ? $1::uuid::text) and not p.id=any($2::uuid[]) order by p.name,p.id`,
      [a.id, a.blocked, Date.now()],
    )
  ).rows;
}
