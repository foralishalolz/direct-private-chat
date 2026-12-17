import { pool } from '@/db';
import type { Account } from './access';

// Acknowledge only an incoming letter that actually exists. Never use the
// reader's clock or advance past the supplied letter during concurrent sends.
// The notification is released by Postgres only after this update commits.
export async function acknowledge(a: Account, peer: string, id: string, read: boolean) {
  if (peer === a.id || a.blocked.includes(peer)) return;
  const [one, two] = [a.id, peer].sort();
  await pool.query(
    `with target as (
      select (m->>'at')::bigint as stamp
      from bkcho.conversations c, jsonb_array_elements(c.room->'letters') m
      where c.a=$1 and c.b=$2 and m->>'id'=$3 and m->>'by'=$4::text
      and (m->>'at')::bigint > coalesce((c.room->'cleared'->>$5)::bigint,0)
      and exists(select 1 from bkcho.accounts p where p.id=$4::uuid and not (p.blocked ? $5))
      limit 1
    ), updated as (
      update bkcho.conversations c set
        room = c.room || jsonb_build_object('delivered',
          coalesce(c.room->'delivered','{}') || jsonb_build_object($5::text,
            greatest(coalesce((c.room->'delivered'->>$5)::bigint,0),t.stamp)))
        || case when $6 then jsonb_build_object(
          'reads', c.room->'reads' || jsonb_build_object($5::text,t.stamp),
          'readTimes', coalesce(c.room->'readTimes','{}') || jsonb_build_object($5::text,$7::bigint))
          else '{}'::jsonb end,
        changed=greatest(c.changed,$7::bigint)
      from target t where c.a=$1 and c.b=$2
        and coalesce((c.room->(case when $6 then 'reads' else 'delivered' end)->>$5)::bigint,0)<t.stamp
      returning t.stamp
    )
    select pg_notify('bitchat_events', json_build_object('to',$4::text,'event',
      json_build_object('type','activity','by',$5::text,'kind',case when $6 and $8 then 'read' else 'delivered' end,
      'at',stamp,'time',$7::bigint))::text),
      case when $6 then pg_notify('bitchat_events',json_build_object('to',$5::text,'event',
      json_build_object('type','selfRead','by',$4::text,'at',stamp))::text) end
    from updated`,
    [one, two, id, peer, a.id, read, Date.now(), a.desk.receipts !== false],
  );
}
