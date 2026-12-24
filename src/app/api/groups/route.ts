import { placementKey, placementOwner, maxPlacementsPerSource } from '@/lib/stickers';
import { after } from 'next/server';
import { notifyGroup } from '@/server/push';
import { pool } from '@/db';
import { check, fail, requireAccount, assertScope, HttpError } from '@/server/access';
import { isPack } from '@/lib/stickers';
import { isEmoji, valid, placement } from '@/server/validation';

import { groupIcons, type Role, type Post } from '@/lib/groups';
import { z } from 'zod';

const uuid = z.uuid(),
  title = z.string().trim().min(1).max(60),
  icon = z.enum(groupIcons),
  text = z
    .string()
    .trim()
    .min(1)
    .max(3000)
    .refine((v) => !v.startsWith('[bc-video:'));
const setup = {
  title,
  icon,
  description: z.string().trim().max(240).default(''),
  announcements: z.boolean().default(false),
};
const schema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('create'),
    ...setup,
    people: z.array(uuid).min(1).max(49),
  }),
  z.object({ op: z.literal('update'), gid: uuid, ...setup }),
  z.object({
    op: z.enum(['accept', 'leave', 'mute', 'read']),
    gid: uuid,
    through: z.number().int().positive().optional(),
  }),
  z.object({
    op: z.enum(['invite', 'remove', 'promote', 'demote', 'transfer']),
    gid: uuid,
    person: uuid,
  }),
  z.object({
    op: z.literal('send'),
    gid: uuid,
    body: text,
    video: uuid.optional(),
    reply: uuid.optional(),
    options: z.array(z.string().trim().min(1).max(90)).min(2).max(6).optional(),
  }),
  z.object({
    op: z.literal('place'),
    gid: uuid,
    id: uuid,
    stickerId: uuid.optional(),
    placement: placement.refine((p) => isEmoji(p.value) || isPack(p.value)).nullable(),
  }),
  z.object({ op: z.literal('edit'), gid: uuid, id: uuid, body: text }),
  z.object({ op: z.enum(['delete', 'pin']), gid: uuid, id: uuid }),
  z.object({
    op: z.literal('react'),
    gid: uuid,
    id: uuid,
    reaction: z.union([
      z.literal(''),
      z
        .string()
        .max(48)
        .refine((v) => isEmoji(v) || isPack(v)),
    ]),
    mode: z.literal('set').optional(),
  }),
  z.object({
    op: z.literal('vote'),
    gid: uuid,
    id: uuid,
    option: z.number().int().min(0).max(5),
  }),
]);
const denied = () => new HttpError('This group is unavailable.', 403);
const visible = 'not(p.blocked ? $1::uuid::text or p.id=any($2::uuid[])) and not p.banned';
const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount();
    const q = new URL(req.url).searchParams;
    const gid = q.has('id') ? valid(uuid, q.get('id')) : null;
    const before = q.has('before')
      ? valid(z.coerce.number().int().positive(), q.get('before'))
      : Number.MAX_SAFE_INTEGER;
    const args = [a.id, a.blocked, gid];
    const { rows } = await pool.query(
      `select g.id,g.title,g.description,g.icon,g.announcements,m.role,m.muted,
 (select count(*)::int from bkcho.chat_members where gid=g.id and role!='invited') as count,
 case when m.role!='invited' then (select count(*)::int from bkcho.chat_posts t join bkcho.accounts p on p.id=t.author where t.gid=g.id and t.author<>$1 and t.sent>m.seen and ${visible}) else 0 end unread,
 latest.sent::float8 as "lastAt", latest.author=$1 as "lastMine",
 case when latest.body like '[bc-video:%' then 'Video' else left(latest.body,110) end as last
 from bkcho.chat_members m join bkcho.chat_groups g on g.id=m.gid
 left join lateral (
   select t.sent,t.author,t.body from bkcho.chat_posts t join bkcho.accounts p on p.id=t.author
   where t.gid=g.id and m.role!='invited' and ${visible} order by t.sent desc limit 1
 ) latest on true
 where m.person=$1 and ($3::uuid is null or g.id=$3)
 and (m.role!='invited' or exists(select from bkcho.accounts p where p.id=m.inviter and ${visible}))
 order by "lastAt" desc nulls last,g.created desc`,
      args,
    );
    if (!gid) return Response.json({ groups: rows }, { headers });
    const group = rows[0];
    if (!group || group.role === 'invited') throw denied();
    const members = await pool.query(
      `select p.id,p.name,p.username,m.role from bkcho.chat_members m join bkcho.accounts p on p.id=m.person where m.gid=$3 and ${visible} and (m.role!='invited' or $4::text in ('admin','owner')) order by m.joined,p.name`,
      [...args, group.role],
    );
    const ids = new Set(members.rows.map((p) => p.id));
    if (!ids.has(a.id)) throw denied();
    const select = `select t.id,t.body,t.author,t.reply,t.sent::float8,t.reactions-'_placements' as reactions,t.reactions->'_placements' as placements,t.poll,t.edited,t.pinned from bkcho.chat_posts t join bkcho.accounts p on p.id=t.author join bkcho.chat_members me on me.gid=t.gid and me.person=$1 and me.role!='invited' where t.gid=$3 and ${visible}`;
    const search = (q.get('q') || '').trim().slice(0, 100);
    const collection = q.get('view');
    // Filter before pagination and the summary limit. The author's original
    // stays in the conversation and can still be unpinned there.
    const pinnedForViewer = ' and t.pinned and t.author <> $1';
    const filter =
      collection === 'polls'
        ? ' and t.poll is not null'
        : collection === 'pins'
          ? pinnedForViewer
          : collection === 'videos'
            ? " and t.body like '[bc-video:%'"
            : collection === 'links'
              ? " and t.body ~* 'https://[^[:space:]]+'"
              : '';

    const [posts, pins] = await Promise.all([
      pool.query<Post>(
        select +
          filter +
          " and t.sent<$4 and ($5::text='' or strpos(lower(t.body),lower($5))>0) order by t.sent desc limit 61",
        [...args, before, search],
      ),
      pool.query<Post>(select + pinnedForViewer + ' and t.sent>me.seen order by t.sent desc limit 10', args),
    ]);
    for (const post of [...posts.rows, ...pins.rows]) {
      const marker = /^\[bc-video:([a-f0-9-]{36})\]$/.exec(post.body);
      if (marker) {
        post.video = '/api/media/' + marker[1];
        post.body = 'Video';
      }
      for (const map of [post.reactions, post.poll?.votes])
        if (map) for (const id of Object.keys(map)) if (!ids.has(id)) delete map[id];
      // Keep the viewer's editing handle, omit other members' IDs from sticker data.
      if (post.placements)
        post.placements = Object.fromEntries(
          Object.entries(post.placements)
            .filter(([key]) => ids.has(placementOwner(key)))
            .map(([key, item], index) => [placementOwner(key) === a.id ? key : String(index), item]),
        );
    }
    return Response.json(
      {
        group,
        members: members.rows,
        messages: posts.rows.slice(0, 60).reverse(),
        more: posts.rows.length > 60,
        pins: pins.rows,
      },
      { headers },
    );
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    check(req, 24000);
    const a = await requireAccount(),
      b = valid(schema, await req.json());
    if (!['leave', 'mute', 'read'].includes(b.op)) assertScope(a, 'Messages');
    const tx = await pool.connect();
    let gid = '',
      now = Date.now();
    const notify = new Set<string>();
    let posted: string | undefined;
    try {
      await tx.query('begin');
      if (b.op === 'create') {
        const r = await tx.query(
          'insert into bkcho.chat_groups(title,icon,description,announcements,created,changed) values($1,$2,$3,$4,$5,$5) returning id',
          [b.title, b.icon, b.description, b.announcements, now],
        );
        gid = r.rows[0].id;
        await tx.query("insert into bkcho.chat_members(gid,person,role,joined) values($1,$2,'owner',$3)", [
          gid,
          a.id,
          now,
        ]);
      } else gid = b.gid;
      const group = (await tx.query('select * from bkcho.chat_groups where id=$1 for update', [gid])).rows[0];
      if (!group) throw denied();
      now = Math.max(now, Number(group.changed) + 1);
      const roster = (
        await tx.query<{ person: string; role: Role; inviter: string }>(
          'select person,role,inviter from bkcho.chat_members where gid=$1 order by joined',
          [gid],
        )
      ).rows;
      const me = roster.find((m) => m.person === a.id);
      if (!me || (me.role === 'invited' && b.op !== 'accept' && b.op !== 'leave')) throw denied();
      const owner = me.role === 'owner',
        admin = owner || me.role === 'admin';
      if (['update', 'pin', 'remove', 'invite'].includes(b.op) && !admin) throw denied();
      if (['transfer', 'promote', 'demote'].includes(b.op) && !owner) throw denied();
      for (const m of roster) if (m.role !== 'invited' || b.op === 'remove' || b.op === 'leave') notify.add(m.person);
      const friends = async (id: string, person: string) =>
        (
          await tx.query(
            'select 1 from bkcho.edges e join bkcho.accounts p on p.id=e.friend join bkcho.accounts q on q.id=e.person where e.person=$1 and e.friend=$2 and not (p.blocked ? q.id::text or q.blocked ? p.id::text or p.banned or q.banned)',
            [id, person],
          )
        ).rowCount;
      if (b.op === 'create' || b.op === 'invite') {
        const people = [...new Set(b.op === 'create' ? b.people : [b.person])];
        if (roster.length + people.length > 50) throw new HttpError('Groups can have up to 50 people.');
        for (const id of people) {
          if (roster.some((m) => m.person === id) || !(await friends(a.id, id)))
            throw new HttpError('Invite a friend who is not already in the group.', 403);
          await tx.query(
            "insert into bkcho.chat_members(gid,person,role,joined,inviter) values($1,$2,'invited',$3,$4)",
            [gid, id, now, a.id],
          );
          notify.add(id);
        }
      } else if (b.op === 'accept') {
        if (me.role !== 'invited' || !(await friends(a.id, me.inviter))) throw denied();
        await tx.query("update bkcho.chat_members set role='member',joined=$3,seen=$3 where gid=$1 and person=$2", [
          gid,
          a.id,
          now,
        ]);
      } else if (b.op === 'leave') {
        await tx.query('delete from bkcho.chat_members where gid=$1 and person=$2', [gid, a.id]);
        if (owner) {
          const successor = roster.find((m) => m.role === 'admin') || roster.find((m) => m.role === 'member');
          if (successor)
            await tx.query("update bkcho.chat_members set role='owner' where gid=$1 and person=$2", [
              gid,
              successor.person,
            ]);
          else await tx.query('delete from bkcho.chat_groups where id=$1', [gid]);
        }
      } else if (b.op === 'update') {
        await tx.query('update bkcho.chat_groups set title=$2,icon=$3,description=$4,announcements=$5 where id=$1', [
          gid,
          b.title,
          b.icon,
          b.description,
          b.announcements,
        ]);
      } else if (b.op === 'mute' || b.op === 'read') {
        notify.clear();
        if (b.op === 'mute')
          await tx.query('update bkcho.chat_members set muted=not muted where gid=$1 and person=$2', [gid, a.id]);
        else
          await tx.query('update bkcho.chat_members set seen=greatest(seen,$3) where gid=$1 and person=$2', [
            gid,
            a.id,
            Math.min(b.through || now, now),
          ]);
      } else if ('person' in b) {
        const other = roster.find((m) => m.person === b.person);
        if (
          !other ||
          other.person === a.id ||
          other.role === 'owner' ||
          (!owner && other.role === 'admin') ||
          (other.role === 'invited' && b.op !== 'remove')
        )
          throw denied();
        if (b.op === 'remove')
          await tx.query('delete from bkcho.chat_members where gid=$1 and person=$2', [gid, b.person]);
        else {
          if (b.op === 'transfer')
            await tx.query("update bkcho.chat_members set role='admin' where gid=$1 and person=$2", [gid, a.id]);
          await tx.query('update bkcho.chat_members set role=$3 where gid=$1 and person=$2', [
            gid,
            b.person,
            b.op === 'transfer' ? 'owner' : b.op === 'promote' ? 'admin' : 'member',
          ]);
        }
      } else if (b.op === 'send') {
        if (group.announcements && !admin) throw new HttpError('Only admins can post.', 403);
        if (
          b.reply &&
          !(await tx.query('select id from bkcho.chat_posts where id=$1 and gid=$2', [b.reply, gid])).rowCount
        )
          throw new HttpError('Reply unavailable.');
        if (b.options && new Set(b.options).size !== b.options.length) throw new HttpError('Choose different options.');
        if (b.video) {
          if (
            b.options ||
            !(
              await tx.query(
                "select 1 from bkcho.media where id=$1 and owner=$2 and peer=$3 and mime like 'group:video/%' and not once and not share and not exists(select 1 from bkcho.chat_posts where gid=$3 and body='[bc-video:'||$1::uuid::text||']')",
                [b.video, a.id, gid],
              )
            ).rowCount
          )
            throw new HttpError('Choose a video uploaded to this group.', 403);
        }
        const sent = await tx.query('insert into bkcho.chat_posts(gid,author,body,sent,reply,poll) values($1,$2,$3,$4,$5,$6) returning id', [
          gid,
          a.id,
          b.video ? '[bc-video:' + b.video + ']' : b.body,
          now,
          b.reply,
          b.options ? { options: b.options, votes: {} } : null,
        ]);
        posted = sent.rows[0].id;
      } else if ('id' in b) {
        const p = (
          await tx.query<Post>(
            `select t.*,t.reactions->'_placements' as placements from bkcho.chat_posts t join bkcho.accounts p on t.author=p.id where t.gid=$3 and t.id=$4 and ${visible} for update of t`,
            [a.id, a.blocked, gid, b.id],
          )
        ).rows[0];
        if (!p) throw new HttpError('Message unavailable.', 404);
        if (b.op === 'place') {
          // A reserved key in the locked post's JSONB keeps stickers separate
          // from ordinary UUID reaction keys without modifying the schema.
          if (b.placement?.target && b.placement.target !== b.id) {
            const target = await tx.query(
              `select t.id from bkcho.chat_posts t join bkcho.accounts p on t.author=p.id where t.gid=$3 and t.id=$4 and ${visible}`,
              [a.id, a.blocked, gid, b.placement.target],
            );
            if (!target.rowCount) throw new HttpError('Sticker target unavailable.', 404);
          }
          const placements = p.placements || {};
          const key = placementKey(a.id, b.stickerId);
          if (b.placement) {
            if (
              !placements[key] &&
              Object.keys(placements).filter((k) => placementOwner(k) === a.id).length >= maxPlacementsPerSource
            )
              throw new HttpError('Remove an existing sticker to add another here.', 400);
            placements[key] = b.placement;
          } else delete placements[key];
          await tx.query(
            "update bkcho.chat_posts set reactions=jsonb_set(reactions,'{_placements}',$1::jsonb) where id=$2",
            [placements, b.id],
          );
        } else if (b.op === 'react') {
          if (!b.reaction || (b.mode !== 'set' && p.reactions[a.id] === b.reaction)) delete p.reactions[a.id];
          else p.reactions[a.id] = b.reaction;
          await tx.query('update bkcho.chat_posts set reactions=$1 where id=$2', [p.reactions, b.id]);
        } else if (b.op === 'vote') {
          if (!p.poll?.options[b.option]) throw new HttpError('Option unavailable.');
          if (p.poll.votes[a.id] === b.option) delete p.poll.votes[a.id];
          else p.poll.votes[a.id] = b.option;
          await tx.query('update bkcho.chat_posts set poll=$1 where id=$2', [p.poll, b.id]);
        } else if (b.op === 'pin') await tx.query('update bkcho.chat_posts set pinned=not pinned where id=$1', [b.id]);
        else if (b.op === 'delete' && (p.author === a.id || admin))
          await tx.query('delete from bkcho.chat_posts where id=$1', [b.id]);
        else if (
          b.op === 'edit' &&
          p.author === a.id &&
          !p.poll &&
          !p.body.startsWith('[bc-video:') &&
          (!group.announcements || admin)
        )
          await tx.query('update bkcho.chat_posts set body=$1,edited=true where id=$2', [b.body, b.id]);
        else throw denied();
      }
      if (notify.size) await tx.query('update bkcho.chat_groups set changed=$1 where id=$2', [now, gid]);
      if (notify.size)
        await tx.query(
          `select pg_notify('bitchat_events', json_build_object('to',recipient,'event',json_build_object('type','group','by',$2::text,'gid',$3::text))::text) from unnest($1::uuid[]) recipient where recipient<>$2::uuid`,
          [[...notify], a.id, gid],
        );
      await tx.query('commit');
    } catch (e) {
      await tx.query('rollback');
      throw e;
    } finally {
      tx.release();
    }
    if (posted) after(() => notifyGroup(gid, posted!, a.id));
    return Response.json({ ok: true, gid });
  } catch (e) {
    return fail(e);
  }
}
