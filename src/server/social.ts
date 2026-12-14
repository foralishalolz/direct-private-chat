import { pool } from '@/db';
import type { Account } from './access';
import { dayMs, type Moment } from '@/lib/model';
export const friendSQL = `exists(select 1 from bkcho.edges e where e.person=$1 and e.friend=p.id)`;
export const mutualSQL = `exists(select 1 from bkcho.edges e join bkcho.edges f on e.friend=f.person join bkcho.accounts middle on middle.id=e.friend
where e.person=$1 and f.friend=p.id and not(middle.blocked ? $1::uuid::text or middle.blocked ? p.id::text or p.blocked ? middle.id::text or a.blocked ? middle.id::text))`;
export async function feed(a: Account, id?: string) {
  const r = await pool.query(
    `select m.post,p.name,p.username,p.pic,p.id from bkcho.moments m join bkcho.accounts p on p.id=m.owner join bkcho.accounts a on a.id=$1
 where (m.created>$2 or m.highlighted) and ($3::uuid is null or m.id=$3)
 and (p.id=a.id or (not p.banned and not(p.blocked ? a.id::text or a.blocked ? p.id::text)
 and (${friendSQL} or (p.desk->>'privateAccount' is distinct from 'true' and
 (m.post->>'audience'='mutual' and ${mutualSQL} or m.post->>'audience'='public' and m.post->>'story'='true' and m.created>$2)))))
 order by m.created desc limit 120`,
    [a.id, Date.now() - dayMs, id || null],
  );
  return r.rows as { post: Moment; id: string; username: string; name: string; pic: string }[];
}
