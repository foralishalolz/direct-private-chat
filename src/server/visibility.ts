import { cardsSchema } from './banners';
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
  const profiles = new Map<string, Pick<Person, 'pic' | 'details' | 'profileBanners'>>();
  if (!ids.length) return profiles;
  const result = await pool.query(
    `select p.id,p.desk->'details' as details,p.desk->'profileBanners' as cards,
 case when p.id=$1 then true
 when p.banned or p.blocked ? $1::uuid::text or v.blocked ? p.id::text then false
 else case coalesce(p.desk->>'bannerMode','account')
 when 'everyone' then true
 when 'contacts' then e.friend is not null
 when 'partner' then exists(select 1 from bkcho.conversations c where c.a=least(p.id,$1) and c.b=greatest(p.id,$1) and c.room->'bond'->>'active'='true')
 when 'account' then coalesce(p.desk->>'privateAccount','false')!='true' or e.friend is not null or exists(select 1 from bkcho.follows f where f.target=p.id and f.follower=$1 and f.accepted)
 else false end end as allowed,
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
  for (const { id, pic, details, cards, allowed } of result.rows) {
    const d = details ? detailsSchema.safeParse(details).data : undefined;
    if (d && (!allowed || cards)) d.banner = '';
    profiles.set(id, {
      pic,
      details: d,
      profileBanners: allowed && cards ? cardsSchema.safeParse(cards).data : undefined,
    });
  }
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
