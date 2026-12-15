import { pool } from '@/db';
import type { Person } from '@/lib/model';
import { z } from 'zod';

export const detailsSchema = z.object({
  pronouns: z.string().trim().max(35),
  links: z
    .array(
      z
        .url({ protocol: /^https?$/ })
        .max(280)
        .refine((s) => {
          try {
            const u = new URL(s);
            return !u.password && !u.username;
          } catch {
            return false;
          }
        }),
    )
    .max(3),
  banner: z.string().trim().max(70),
});
export const photoSchema = z.object({
  mode: z.enum(['everyone', 'contacts', 'except', 'partner', 'chosen', 'none']),
  ids: z.array(z.uuid()).max(500),
});
export const circleSchema = z.array(z.uuid()).max(500);

// Every user-facing path that returns an avatar, including direct media reads,
// consults this same policy. Never send the owner's audience lists to viewers.
export async function visibleProfiles(viewer: string, ids: string[]) {
  const profiles = new Map<string, Pick<Person, 'pic' | 'details'>>();
  if (!ids.length) return profiles;
  const result = await pool.query(
    `select p.id,p.desk->'details' as details,
 case when p.id=$1 then p.pic
 when p.banned or p.blocked ? $1::uuid::text or v.blocked ? p.id::text then ''
 when case coalesce(p.desk->'photoPolicy'->>'mode','everyone')
 when 'everyone' then true
 when 'chosen' then p.desk->'photoPolicy'->'ids' ? $1::uuid::text
 when 'partner' then exists(select 1 from bkcho.conversations c where c.a=least(p.id,$1) and c.b=greatest(p.id,$1) and c.room->'bond'->>'active'='true')
 when 'contacts' then e.friend is not null
 when 'except' then e.friend is not null and not(p.desk->'photoPolicy'->'ids' ? $1::uuid::text)
 else false end then p.pic else '' end as pic
 from bkcho.accounts p join bkcho.accounts v on v.id=$1
 left join bkcho.edges e on e.person=p.id and e.friend=$1
 where p.id=any($2::uuid[])`,
    [viewer, [...new Set(ids)]],
  );
  for (const { id, pic, details } of result.rows)
    profiles.set(id, { pic, details: details ? detailsSchema.safeParse(details).data : undefined });
  return profiles;
}
export async function protectProfiles<T extends { id: string; pic: string }>(viewer: string, people: T[]) {
  const profileMap = await visibleProfiles(
    viewer,
    people.map((p) => p.id),
  );
  for (const p of people) Object.assign(p, profileMap.get(p.id) ?? { pic: '' });
  return people;
}
