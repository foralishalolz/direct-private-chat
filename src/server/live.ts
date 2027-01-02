import { placementKey, placementOwner, maxPlacementsPerSource } from '@/lib/stickers';
import { retainAvatar } from './images';
import { customStamp, isPack } from '@/lib/stickers';
import { protectProfiles } from './visibility';
import { feed, friendshipList } from './social';
import { randomInt } from 'node:crypto';
import { changeBoard } from '@/lib/board';
import type { ArenaAction } from '@/lib/match';
import { and, asc, desc, eq, gt, ilike, inArray, isNotNull, isNull, lt, ne, or, sql, notInArray } from 'drizzle-orm';
import { db, pool } from '@/db';
import { accounts, conversations, media, moments, signals } from '@/db/schema';
import {
  real,
  blankRoom,
  dayMs,
  emptyLive,
  type Boot,
  type Letter,
  type Live,
  type Person,
  type Room,
} from '@/lib/model';
import { apply, type Action } from '@/lib/room';
import { HttpError, lock, self, assertScope, type Account } from './access';
import { seedDesk } from '@/lib/seed';
import { emit, refresh } from './events';

export async function bootstrap(a: Account): Promise<Boot> {
  const now = Date.now(),
    held = lock(a);
  // No private conversations or saved photos in suspended sessions or their server-rendered HTML.
  if (held) return { lock: held, user: self(a), desk: seedDesk(), live: emptyLive() };
  // Accounts from the blue release start on black once. Later light mode choices persist.
  const desk = a.desk.palette === 'violet' ? a.desk : { ...a.desk, dark: true, palette: 'violet' as const };
  delete desk.stickerPacks;
  desk.moments = [];
  desk.rooms = {};
  const [live] = await Promise.all([sync(a), retainAvatar(a.id, a.pic).catch(() => {})]);
  // Send the visible window first. Preserve unread messages and actionable invitations.
  for (const r of Object.values(live.rooms)) {
    if (r.letters.length <= 48) continue;
    const keep = r.letters.length - 36,
      read = r.reads[a.id] || 0;
    r.letters = r.letters.filter((m, i) => i >= keep || (m.by !== a.id && m.at > read) || m.kind === 'request');
    live.partial = true;
  }
  return { user: self(a), desk, live };
}

const publicFields = {
  friendCount: sql<number>`(select count(*)::int from bkcho.edges e join bkcho.accounts f on f.id=e.friend
   where e.person="accounts".id and not f.banned and not(f.blocked ? "accounts".id::text or "accounts".blocked ? f.id::text))`,
  id: accounts.id,
  name: accounts.name,
  pic: sql<string>`''`,
  username: accounts.username,
  bio: accounts.bio,
  privateAccount: sql<boolean>`coalesce(${accounts.desk}->>'privateAccount'='true',false)`,
};
const unlocked = () => or(isNull(accounts.reason), lt(accounts.until, Date.now()));
export async function search(a: Account, q: string, offset = 0) {
  const raw = q.trim().replace(/^@/, '');
  if (!raw) return [];
  const term = '%' + raw.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
  const visible = sql`not (coalesce(${accounts.restriction}->'scopes','[]'::jsonb) ? 'Discovery' and coalesce((${accounts.restriction}->>'until')::bigint,9223372036854775807)>${Date.now()})`;
  const found = await db
    .select({
      ...publicFields,
      friend: sql<boolean>`exists(select from bkcho.edges where person=${a.id} and friend=${accounts.id})`,
    })
    .from(accounts)
    .where(
      and(
        isNotNull(accounts.username),
        unlocked(),
        eq(accounts.banned, false),
        visible,
        ne(accounts.id, a.id),
        sql`not (${accounts.blocked} ? ${a.id})`,
        a.blocked.length ? notInArray(accounts.id, a.blocked) : undefined,
        or(ilike(accounts.name, term), ilike(accounts.username, term)),
      ),
    )
    .orderBy(
      sql`case when lower(${accounts.username})=${raw.toLowerCase()} then 0 when lower(${accounts.name})=${raw.toLowerCase()} then 1 else 2 end`,
      asc(accounts.name),
      asc(accounts.id),
    )
    .offset(offset)
    .limit(50);
  return protectProfiles(a.id, found);
}
// Skip the large JSON column on unchanged polls. A PostgreSQL row version covers
// concurrent edits even within one millisecond. Invalidate for each privacy input,
// daily quiz rollover and ephemeral expiry, independently of the client clock.
async function snapshots(a: Account, now: number, known?: string[]) {
  if (!known) {
    return db
      .select({ a: conversations.a, b: conversations.b, room: conversations.room, version: sql<string | null>`null` })
      .from(conversations)
      .where(or(eq(conversations.a, a.id), eq(conversations.b, a.id)));
  }
  const cleared = Object.fromEntries(Object.entries(a.desk.prefs).map(([id, p]) => [id, p?.cleared || 0]));
  const { rows } = await pool.query<{ a: string; b: string; version: string | null; room: Room | null }>(
    `select a,b,version,case when version=any($2::text[]) then null else room end as room
     from (
       select c.a,c.b,c.room,
         case when not (c.room->'letters' @> '[{"ephemeral":true}]'::jsonb)
         then left(encode(sha256(convert_to(concat_ws('|',$1::text,p.id::text,c.xmin::text,c.changed::text,
              $3::text,coalesce($4::jsonb->>p.id::text,'0'), coalesce(p.desk->>'typing','true'),
              coalesce(p.desk->>'receipts','true')),'UTF8')),'hex'),24) end as version
       from bkcho.conversations c
       join bkcho.accounts p on p.id=case when c.a=$1::uuid then c.b else c.a end
       where (c.a=$1::uuid or c.b=$1::uuid) and not(p.blocked ? $1::text)
     ) selected`,
    [a.id, known, Math.floor(now / dayMs), JSON.stringify(cleared)],
  );
  return rows;
}

export async function sync(a: Account, known?: string[]): Promise<Live> {
  const now = Date.now();
  const [list, incoming, posts, friendships] = a.password
    ? await Promise.all([
        snapshots(a, now, known),
        db
          .select()
          .from(signals)
          .where(
            and(
              eq(signals.to, a.id),
              ne(signals.from, a.id),
              gt(signals.at, now - 50000),
              sql`(${signals.type} <> 'ring' or exists (select 1 from bkcho.call_records cr where cr.id=${signals.call} and cr.status='Ringing' and cr.recipient=${a.id} and cr.caller=${signals.from}))`,
            ),
          )
          .orderBy(asc(signals.at)),
        feed(a),
        friendshipList(a),
      ])
    : [[], [], [], []];
  const rooms: Live['rooms'] = {};
  const versions: Record<string, string> = {};
  for (const c of list) {
    const peer = c.a === a.id ? c.b : c.a,
      room = c.room;
    if (a.blocked.includes(peer)) continue;
    if (c.version) versions[peer] = c.version;
    if (!room) continue;
    if (room.bond.affinity && room.bond.affinity.pick[a.id] === undefined) delete room.bond.affinity.pick[peer];
    if (room.bond.quiz && room.bond.quiz.votes[a.id] === undefined) delete room.bond.quiz.votes[peer];
    if (room.bond.preferenceGame && room.bond.preferenceGame.votes[a.id] === undefined)
      delete room.bond.preferenceGame.votes[peer];
    const cleared = Math.max(room.cleared?.[a.id] || 0, a.desk.prefs[peer]?.cleared || 0);
    room.established = room.letters.some((m) => m.by === a.id);
    delete room.cleared;
    room.letters = room.letters.filter((l) => l.at > cleared && (!l.ephemeral || l.at > now - dayMs));
    if (room.bond.answers[a.id]?.day !== Math.floor(now / dayMs)) delete room.bond.answers[peer];
    rooms[peer] = room;
  }
  const ids = [
    ...new Set([
      ...Object.keys(rooms),
      ...Object.keys(versions),
      ...friendships.filter((f) => f.accepted).map((f) => f.person.id),
      ...a.blocked,
      ...incoming.map((s) => s.from),
      ...a.desk.favorites.filter(real),
      ...a.desk.calls.map((c) => c.person).filter(real),
    ]),
  ];
  const people =
    a.password && ids.length
      ? await db
          .select({
            ...publicFields,
            activeMs: accounts.activeMs,
            activity: accounts.activity,
            presence: sql<boolean>`coalesce(${accounts.desk}->>'presence'!='false',true)`,
            friend: sql<boolean>`exists(select from bkcho.edges where person=${a.id} and friend=${accounts.id})`,
            receipts: sql<boolean>`coalesce((${accounts.desk}->>'receipts')::boolean,true)`,
            typing: sql<boolean>`coalesce((${accounts.desk}->>'typing')::boolean,true)`,
          })
          .from(accounts)
          .where(
            and(
              ne(accounts.id, a.id),
              isNotNull(accounts.username),
              inArray(accounts.id, ids),
              sql`not (${accounts.blocked} ? ${a.id})`,
            ),
          )
      : [];
  for (const p of people) {
    const room = rooms[p.id];
    if (!room) continue;
    if (!p.receipts) {
      delete room.reads[p.id];
      if (room.readTimes) delete room.readTimes[p.id];
    }
    if (!p.typing) delete room.typing[p.id];
  }
  const available = new Set(people.map((p) => p.id));
  for (const id of Object.keys(rooms)) if (!available.has(id)) delete rooms[id];
  for (const id of Object.keys(versions)) if (!available.has(id)) delete versions[id];
  const profiles = people.map(
    ({ id, name, pic, bio, username, activeMs, activity, presence, friend, friendCount, privateAccount }) => ({
      id,
      name,
      pic,
      bio,
      username,
      friendCount,
      friend,
      privateAccount,
      ...(presence && friend ? { activeMs, activity } : {}),
    }),
  ) as Person[];
  for (const { id, name, pic, username } of posts)
    if (id !== a.id && !available.has(id)) {
      profiles.push({ id, name, pic, username });
      available.add(id);
    }
  await protectProfiles(a.id, [...profiles, ...friendships.map((f) => f.person)]);
  return {
    rooms,
    versions: known ? versions : undefined,
    friendships,
    people: profiles,
    moments: posts.map((p) => p.post),
    signals: incoming.filter((s) => !a.blocked.includes(s.from) && available.has(s.from)),
  };
}
export async function eligible(a: Account, peer: string, query: Pick<typeof db, 'select'> = db) {
  if (!a.password || a.id === peer) throw new HttpError('Create an account to connect.', 403);
  const [friend] = await query
    .select({
      username: accounts.username,
      banned: accounts.banned,
      reason: accounts.reason,
      until: accounts.until,
      blocked: accounts.blocked,
      privateAccount: sql<boolean>`${accounts.desk}->>'privateAccount'='true'`,
      friend: sql<boolean>`exists(select from bkcho.edges where person=${a.id} and friend=${accounts.id})`,
    })
    .from(accounts)
    .where(eq(accounts.id, peer));
  if (friend?.privateAccount && !friend.friend)
    throw new HttpError('This account is private. Send a friend request first.', 403);
  if (
    !friend?.username ||
    friend.banned ||
    (friend.reason && (!friend.until || friend.until > Date.now())) ||
    friend.blocked.includes(a.id) ||
    a.blocked.includes(peer)
  )
    throw new HttpError('This account is unavailable.', 404);
}
export async function change(a: Account, peer: string, action: Action | ArenaAction, stickers: Letter[] = []) {
  if (
    stickers.length &&
    (action.op !== 'send' ||
      (action.message.kind !== 'sticker' && (action.message.kind || stickers.some((m) => m.kind))))
  )
    throw new HttpError('Select stickers first.');
  const canLeave =
    action.op === 'leave' ||
    action.op === 'clear' ||
    action.op === 'undo' ||
    action.op === 'decline' ||
    (action.op === 'couple' && !action.on) ||
    (action.op === 'closer' && action.intent === 'leave');
  if (!canLeave) await eligible(a, peer);
  if (!canLeave && action.op !== 'read' && action.op !== 'open') assertScope(a, 'Messages');
  if (['stroke', 'removeStroke', 'clearInk'].includes(action.op)) assertScope(a, 'Live Draw');
  if ((action.op === 'send' && action.message.kind === 'request') || (action.op === 'couple' && action.on))
    assertScope(a, 'Couple requests');
  if (action.op === 'typing') {
    if (a.desk.typing !== false)
      await emit(peer, {
        type: 'activity',
        kind: 'typing',
        by: a.id,
        at: action.stop ? 0 : Date.now(),
        time: action.order,
      });
    return;
  }
  let delivered: import('@/lib/model').Letter | undefined;
  let readTime = 0;
  const [one, two] = [a.id, peer].sort();
  const decision = await db.transaction(async (tx) => {
    const stamp =
      action.op === 'send'
        ? action.message.sticker
        : action.op === 'place'
          ? action.placement?.value
          : action.op === 'react'
            ? action.text
            : action.op === 'stroke'
              ? action.stroke.stamp
              : undefined;
    const bundle = action.op === 'send' ? action.message.bundle : undefined;
    if (bundle && action.op === 'send') action.message.text = 'Sticker pack · ' + bundle.name;
    if (bundle || (stickers.length && action.op === 'send' && action.message.kind === 'sticker')) {
      const selected = bundle ? bundle.items.map((sticker) => ({ sticker })) : stickers;
      const ids = selected.flatMap((m) => (m.sticker && customStamp.test(m.sticker) ? [m.sticker.slice(2)] : []));
      const assets = ids.length
        ? await tx.execute(
            sql`update bkcho.stickers set used=true where id in (${sql.join(
              ids.map((id) => sql`${id}::uuid`),
              sql`,`,
            )}) and owner=${a.id} and saved and kind='sticker' and size=octet_length(bytes) returning id, mime`,
          )
        : { rows: [] };
      const allowed = new Set(
        assets.rows.map((asset) => (String(asset.mime).startsWith('video/') ? 'v:' : 's:') + asset.id),
      );
      if (selected.some((m) => !m.sticker || (!isPack(m.sticker) && !allowed.has(m.sticker))))
        throw new HttpError('Choose items from your library.', 403);
    }
    if (action.op === 'send' && stamp && isPack(stamp)) {
      action.message.mini = false;
      action.message.text = 'Sticker';
    }
    if (stamp && customStamp.test(stamp)) {
      const asset = await tx.execute(
        sql`update bkcho.stickers set used=true where id=${stamp.slice(2)} and owner=${a.id} and saved and size=octet_length(bytes) and (mime like 'video/%')=${stamp.startsWith('v:')} returning kind`,
      );
      if (!asset.rowCount) throw new HttpError('Choose an item from your sticker library.', 403);
      if (action.op === 'send') {
        action.message.mini = asset.rows[0].kind === 'emoji';
        action.message.text = action.message.mini ? 'Custom emoji' : 'Sticker';
      }
    }
    const where = and(eq(conversations.a, one), eq(conversations.b, two));
    if (action.op === 'send' || action.op === 'stroke' || (action.op === 'arcade' && action.command === 'invite'))
      await tx
        .insert(conversations)
        .values({ a: one, b: two, room: blankRoom(), changed: Date.now() })
        .onConflictDoNothing();
    // Text bursts only need the last timestamp and the IDs being retried. Lock
    // the same row as edits and receipts, keeping the rest of its history in Postgres.
    const textIds =
      action.op === 'send' && !action.message.kind && stickers.every((m) => !m.kind)
        ? [action.message.id, ...stickers.map((m) => m.id)]
        : null;
    const column = conversations.room;
    const [current] = await tx
      .select({
        room: textIds
          ? sql<Room>`jsonb_build_object(
        'bond', ${column}->'bond', 'typing', ${column}->'typing', 'vanish', ${column}->'vanish',
        'letters', coalesce((select jsonb_agg(item order by pos)
          from (select item,pos,count(*) over() as last_pos
            from jsonb_array_elements(${column}->'letters') with ordinality as entries(item,pos)) messages
          where item->>'id'=any(${sql.param(textIds)}::text[]) or pos=last_pos), '[]'::jsonb)
      )`
          : column,
      })
      .from(conversations)
      .where(where)
      .for('update');
    // A response may be lost after commit. Reuse the original order and timestamps
    // on retry without publishing a second event or claiming media twice.
    if (current && action.op === 'send') {
      const batch = [action.message, ...stickers];
      const existing = new Map(current.room.letters.map((m) => [m.id, m]));
      if (batch.some((m) => existing.has(m.id))) {
        const unsent: Letter[] = [];
        for (const m of batch) {
          const committed = existing.get(m.id);
          if (!committed) {
            unsent.push(m);
            continue;
          }
          if (committed.by !== a.id) throw new HttpError('Message ID conflict.', 409);
          m.at = committed.at;
        }
        if (!unsent.length) return 'duplicate' as const;
        if (batch.some((m) => m.kind)) throw new HttpError('Message ID conflict.', 409);
        // Recovered outboxes can overlap a previously committed batch.
        // Publish only new messages and acknowledge every original ID.
        action = { op: 'send', message: unsent[0] };
        stickers = unsent.slice(1);
      }
    }
    // Never treat a private, view-once or profile upload as ordinary cacheable media.
    if (action.op === 'send' && ['photo', 'audio', 'video'].includes(action.message.kind || '')) {
      const id = action.message.url?.split('/').at(-1);
      if (!id || !real(id)) throw new HttpError('Invalid attachment.');
      const [file] = await tx
        .select({ mime: media.mime })
        .from(media)
        .where(
          and(
            eq(media.id, id),
            eq(media.owner, a.id),
            eq(media.peer, peer),
            eq(media.share, false),
            eq(media.once, false),
          ),
        );
      if (
        !file?.mime.startsWith(
          action.message.kind === 'audio' ? 'audio/' : action.message.kind === 'video' ? 'video/' : 'image/',
        )
      )
        throw new HttpError('Choose a regular attachment for this chat.', 403);
    }
    if (action.op === 'send' && action.message.kind === 'once') {
      const m = action.message;
      const type = m.onceType ?? 'photo';
      if (m.captionUrl && type !== 'photo') throw new HttpError('Choose a photo for this caption.');
      // A long press can change a previously uploaded draft to one-view.
      // Only an unused upload owned by this sender and addressed to this chat qualifies.
      for (const url of [m.url, m.captionUrl].filter(Boolean) as string[]) {
        const key = url.slice('/api/media/'.length);
        const mime =
          type === 'instantPhoto'
            ? 'instant:image/jpeg'
            : type === 'instantVideo'
              ? 'instant:video/%'
              : url === m.captionUrl || type === 'text'
                ? 'text/plain'
                : type === 'voice'
                  ? 'audio/%'
                  : 'image/%';
        if (!real(key) || current?.room.letters.some((l) => l.url === url || l.captionUrl === url))
          throw new HttpError('Upload unavailable.');
        const row =
          await tx.execute(sql`update bkcho.media set once=true where id=${key} and owner=${a.id} and peer=${peer} and not share and not claimed and mime like ${mime} and (mime not like 'instant:%' or (once and created > ${Date.now() - dayMs}))
         and not exists(select 1 from bkcho.plans where image=${key}) returning id`);
        if (!row.rowCount) throw new HttpError('Upload unavailable.');
      }
      m.text = type.startsWith('instant')
        ? 'Instant'
        : type === 'voice'
          ? 'Listen once'
          : type === 'text'
            ? 'View once message'
            : 'View once photo';
    }
    if (action.op === 'appearance') {
      if (!current?.room.bond.active) throw new HttpError('Match in Love Space to share a theme.', 403);
      const url = action.look.wallpaper;
      if (url) {
        const file = url.slice('/api/media/'.length);
        if (!real(file)) throw new HttpError('Invalid photo');
        const [image] = await tx
          .select({
            id: media.id,
            owner: media.owner,
            peer: media.peer,
            created: media.created,
            mime: media.mime,
            once: media.once,
          })
          .from(media)
          .where(eq(media.id, file));
        if (
          !image ||
          image.once ||
          !image.mime.startsWith('image/') ||
          image.created < Date.now() - dayMs ||
          !(
            (image.owner === a.id && image.peer === peer) ||
            (current.room.bond.appearance?.wallpaper === url && image.owner === peer && image.peer === a.id)
          )
        )
          throw new HttpError('Choose a new photo to share.', 403);
      }
    }
    if (!current) {
      if (action.op === 'react' || action.op === 'place') throw new HttpError('Message unavailable.', 404);
      if (action.op === 'arcade') throw new HttpError('That match is no longer available.', 404);
      return;
    }
    if (
      action.op === 'couple' &&
      action.on &&
      !current.room.letters.some((l) => l.by === peer && l.kind === 'request' && !l.declined)
    )
      throw new HttpError('That request is no longer available.', 409);
    if (
      action.op === 'send' &&
      action.message.kind === 'request' &&
      (current.room.bond.active || current.room.letters.some((l) => l.kind === 'request' && !l.declined))
    )
      throw new HttpError('A request already exists.', 409);
    const now = action.op === 'send' ? Math.max(Date.now(), (current.room.letters.at(-1)?.at || 0) + 1) : Date.now();
    if (
      action.op === 'closer' &&
      action.intent === 'invite' &&
      (!current.room.bond.active ||
        (current.room.bond.touch &&
          current.room.bond.touch.status !== 'ended' &&
          now - current.room.bond.touch.at < 5000))
    )
      throw new HttpError('Check your active invitation.', 409);
    if ('id' in action && action.op !== 'removeStroke') {
      const actionId = action.id;
      const letter = current.room.letters.find((m) => m.id === actionId);
      if (
        (action.op === 'react' || action.op === 'place') &&
        (!letter || letter.at <= (a.desk.prefs[peer]?.cleared || 0) || (letter.ephemeral && letter.at <= now - dayMs))
      )
        throw new HttpError('Message unavailable.', 404);
      if (letter && letter.at <= (current.room.cleared?.[a.id] || 0)) throw new HttpError('Message unavailable.', 404);
    }
    if (action.op === 'place' && action.placement) {
      const sourceId = action.id;
      const entries = current.room.letters.find((m) => m.id === sourceId)?.placements || {};
      const key = placementKey(a.id, action.stickerId);
      if (
        !entries[key] &&
        Object.keys(entries).filter((k) => placementOwner(k) === a.id).length >= maxPlacementsPerSource
      )
        throw new HttpError('Remove an existing sticker to add another here.', 400);
    }
    if (action.op === 'place' && action.placement?.target) {
      const targetId = action.placement.target;
      const target = current.room.letters.find((m) => m.id === targetId);
      if (
        !target ||
        target.at <= Math.max(a.desk.prefs[peer]?.cleared || 0, current.room.cleared?.[a.id] || 0) ||
        (target.ephemeral && target.at <= now - dayMs)
      )
        throw new HttpError('Sticker target unavailable.', 404);
    }
    if (action.op === 'arcade') {
      if (!changeBoard(current.room, action, a.id, peer, now, () => randomInt(1, 7)))
        throw new HttpError('This turn has changed. Board refreshed.', 409);
    } else apply(current.room, action, a.id, peer, now, true);
    if (action.op === 'send') {
      const messageId = action.message.id;
      delivered = current.room.letters.findLast((m) => m.id === messageId && m.by === a.id);
      if (!delivered) throw new HttpError('Message could not be sent.', 409);
      action.message.at = delivered.at;
      for (const [i, m] of stickers.entries()) {
        apply(current.room, { op: 'send', message: m }, a.id, peer, now + i + 1, true);
        const committed = current.room.letters.at(-1);
        if (!committed || committed.id !== m.id || committed.by !== a.id)
          throw new HttpError('Could not send the selected stickers.', 409);
        m.at = committed.at;
        stickers[i] = committed;
      }
    }
    if (action.op === 'react') {
      // Publish the resulting value, never a toggle. Keep events in database
      // commit order, including rapid replacements and removal.
      const key = action.id;
      const letter = current.room.letters.find((m) => m.id === key)!;
      const event = {
        type: 'reaction',
        by: a.id,
        id: key,
        text: letter.reactions?.[a.id] || '',
      };
      const packets = [JSON.stringify({ to: a.id, event: { type: 'refresh', by: peer } })];
      if (letter.at > (current.room.cleared?.[peer] || 0)) packets.push(JSON.stringify({ to: peer, event }));
      await tx
        .update(conversations)
        .set({ room: current.room, changed: now })
        .where(where)
        .returning({
          updated: sql`(select count(pg_notify('bitchat_events',v)) from unnest(${sql.param(packets)}::text[]) v)`,
        });
      return;
    }
    if (action.op === 'read') readTime = now;
    if (delivered) {
      const payload = JSON.stringify({
        to: peer,
        event: {
          type: 'message',
          by: a.id,
          message: delivered,
          more: stickers.length ? stickers : undefined,
        },
      });
      const fragments =
        Buffer.byteLength(payload) < 7500
          ? [payload]
          : [delivered, ...stickers].map((message) =>
              JSON.stringify({
                to: peer,
                event: { type: 'message', by: a.id, message },
              }),
            );
      // Large Unicode messages exceed NOTIFY limits. Send in-order UTF-8-safe envelope parts.
      const frames = fragments.flatMap((frame) => {
        if (Buffer.byteLength(frame) < 7500) return [frame];
        const data = Buffer.from(frame).toString('base64'),
          id = crypto.randomUUID();
        return Array.from({ length: Math.ceil(data.length / 6000) }, (_, i) =>
          JSON.stringify({
            to: peer,
            event: {
              type: 'fragment',
              by: a.id,
              id,
              i,
              n: Math.ceil(data.length / 6000),
              data: data.slice(i * 6000, i * 6000 + 6000),
            },
          }),
        );
      });
      const mirror = JSON.stringify({
        to: a.id,
        event: {
          type: 'sendAck',
          by: peer,
          items: [delivered, ...stickers].map(({ id, at }) => ({ id, at })),
        },
      });
      await tx
        .update(conversations)
        .set({
          room: textIds
            ? sql`${column} || jsonb_build_object(
            'letters', (${column}->'letters') || ${JSON.stringify([delivered, ...stickers])}::jsonb,
            'typing', ${JSON.stringify(current.room.typing)}::jsonb,
            'bond', ${JSON.stringify(current.room.bond)}::jsonb
          )`
            : current.room,
          changed: now + stickers.length,
        })
        .where(where)
        .returning({
          sent: sql`(select count(pg_notify('bitchat_events',v)) from unnest(${sql.param(frames)}::text[]) v)`,
          mirrored: sql`pg_notify('bitchat_events', ${mirror})`,
        });
    } else await tx.update(conversations).set({ room: current.room, changed: now }).where(where);
    if (action.op === 'arcade') return current.room.matches?.[action.game];
  });
  if (action.op === 'react' || delivered || decision === 'duplicate') return decision;
  if (action.op === 'read') {
    if (readTime && a.desk.receipts !== false)
      await emit(peer, {
        type: 'activity',
        kind: 'read',
        by: a.id,
        at: readTime,
      }).catch(() => undefined);
  } else if (action.op !== 'clear') await refresh(peer, a.id);
  return decision;
}
