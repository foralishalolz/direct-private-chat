import { acknowledge } from '@/server/receipts';
import { feed } from '@/server/social';
import { verifyPublicImage } from '@/server/images';
import { createHash } from 'node:crypto';
import { after } from 'next/server';
import { notifyDevices } from '@/server/push';
import { z } from 'zod';
import { and, eq, lt, sql, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { accounts, conversations, moments, signals, callRecords } from '@/db/schema';
import { account, check, fail, HttpError, lock, requireAccount, self, assertScope, Reconnect } from '@/server/access';
import { message, actionSchema, postSchema, signalSchema, valid } from '@/server/validation';
import { change, eligible, search, sync } from '@/server/live';
import { refresh } from '@/server/events';
import { isSticker } from '@/lib/stickers';
import { dayMs } from '@/lib/model';

export async function GET(req: Request) {
  try {
    check(req);
    const a = await account(true);
    if (!a) throw new Reconnect();
    const held = lock(a);
    if (held) return Response.json({ lock: held });
    const q = new URL(req.url).searchParams.get('q');
    if (q !== null)
      return Response.json({
        people: await search(
          a,
          q.slice(0, 60),
          valid(z.coerce.number().int().min(0).max(10000), new URL(req.url).searchParams.get('offset') || 0),
        ),
      });
    // Only validate against this session's already-authorized snapshot. No private response is cached.
    const live = await sync(a);
    // Hash only the authorized representation, after privacy, expiry and clearing rules.
    // Legacy clients get full snapshots. Current clients can reuse unchanged rooms in memory.
    if (req.headers.has('x-room-versions')) {
      const known = new Set((req.headers.get('x-room-versions') || '').slice(0, 3600).split(','));
      const versions: Record<string, string> = {};
      for (const [id, room] of Object.entries(live.rooms)) {
        const token = createHash('sha256')
          .update(a.id + id + JSON.stringify(room))
          .digest('base64url')
          .slice(0, 24);
        versions[id] = token;
        if (known.has(token)) delete live.rooms[id];
      }
      live.versions = versions;
    }
    const snapshot = JSON.stringify({ live, owner: a.id, user: self(a) });
    const etag = '"' + createHash('sha256').update(snapshot).digest('base64url') + '"';
    const headers = {
      'Cache-Control': 'private, no-store',
      'Content-Type': 'application/json',
      ETag: etag,
      Vary: 'Cookie, X-Room-Versions',
    };
    if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
    return new Response(snapshot, { headers });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    check(req);
    const a = await requireAccount(),
      body = await req.json(),
      now = Date.now();
    if (body.owner && a.id !== body.owner) throw new HttpError('Session changed.', 403);
    if (body.op === 'texts') {
      const { peer, items } = valid(
        z.object({
          peer: z.uuid(),
          items: z
            .array(message.refine((m) => !m.kind && !m.url && !m.sticker))
            .min(1)
            .max(40),
        }),
        body,
      );
      if (new Set(items.map((m) => m.id)).size !== items.length) throw new HttpError('Duplicate message.');
      const [first, ...rest] = items;
      const result = await change(a, peer, { op: 'send', message: first }, rest);
      if (result !== 'duplicate')
        after(() =>
          notifyDevices(peer, {
            category: 'Messages',
            from: a.id,
            kind: 'message',
            messageId: items.at(-1)!.id,
          }),
        );
      return Response.json({
        ok: true,
        at: first.at,
        times: items.map((m) => m.at),
      });
    }
    if (body.op === 'receipt') {
      const { peer, id, read } = valid(z.object({ peer: z.uuid(), id: z.uuid(), read: z.boolean() }), body);
      await acknowledge(a, peer, id, read);
      return Response.json({ ok: true });
    }
    if (body.op === 'stickers') {
      const { peer, items, reply } = valid(
        z.object({
          peer: z.uuid(),
          items: z
            .array(
              z.object({
                id: z.uuid(),
                sticker: z.string().max(48).refine(isSticker),
              }),
            )
            .min(1)
            .max(24),
          reply: z.uuid().optional(),
        }),
        body,
      );
      if (new Set(items.map((m) => m.id)).size !== items.length) throw new HttpError('Invalid selection.');
      const [first, ...rest] = items.map(({ id, sticker }, i) => ({
        id,
        sticker,
        by: a.id,
        at: now,
        kind: 'sticker' as const,
        text: 'Sticker',
        reply: i === 0 ? reply : undefined,
      }));
      if ((await change(a, peer, { op: 'send', message: first }, rest)) !== 'duplicate')
        after(() =>
          notifyDevices(peer, {
            category: 'Messages',
            from: a.id,
            kind: 'message',
            messageId: items.at(-1)!.id,
          }),
        );
      return Response.json({
        ok: true,
        at: first.at,
        times: [first, ...rest].map((m) => m.at),
      });
    }
    if (body.op === 'room') {
      const cmd = valid(actionSchema, body.action);
      const peer = valid(z.uuid(), body.peer);
      const match = await change(a, peer, cmd);
      if (cmd.op === 'arcade' && match && match !== 'duplicate') {
        const invite = cmd.command === 'invite';
        if (invite || (match.status === 'live' && match.players[match.turn] === peer))
          after(() =>
            notifyDevices(peer, {
              category: 'Games',
              from: a.id,
              kind: invite ? 'invite' : 'turn',
              game: match.game,
            }),
          );
        return Response.json({ ok: true, match });
      }
      if (cmd.op === 'closer' && cmd.intent === 'invite')
        after(() =>
          notifyDevices(peer, {
            category: 'Together',
            from: a.id,
            kind: 'together',
          }),
        );
      if (cmd.op === 'send') {
        const group = ['request', 'pulse', 'invite', 'game', 'affection'].includes(cmd.message.kind || '');
        if (match !== 'duplicate')
          after(() =>
            notifyDevices(peer, {
              category: group ? 'Together' : 'Messages',
              from: a.id,
              kind: group ? 'together' : 'message',
              messageId: cmd.message.id,
            }),
          );
        return Response.json({ ok: true, at: cmd.message.at });
      }
    } else if (body.op === 'signal') {
      const args = valid(signalSchema, body.signal);
      if (!['end', 'reject'].includes(args.type)) assertScope(a, 'Calls');
      await eligible(a, args.to);
      let missed = false;
      if (args.type === 'ring') {
        const [created] = await db
          .insert(callRecords)
          .values({
            id: args.call,
            caller: a.id,
            recipient: args.to,
            started: now,
            status: 'Ringing',
          })
          .onConflictDoNothing()
          .returning({ id: callRecords.id });
        if (!created) return Response.json({ ok: true });
      } else if (args.type === 'accept' || args.type === 'reject') {
        await db
          .update(callRecords)
          .set(args.type === 'accept' ? { status: 'Accepted', answered: now } : { status: 'Declined', ended: now })
          .where(
            and(
              eq(callRecords.id, args.call),
              eq(callRecords.caller, args.to),
              eq(callRecords.recipient, a.id),
              eq(callRecords.status, 'Ringing'),
            ),
          );
      } else if (args.type === 'end') {
        const [record] = await db.select().from(callRecords).where(eq(callRecords.id, args.call));
        if (
          !record ||
          record.ended ||
          !(
            (record.caller === a.id && record.recipient === args.to) ||
            (record.recipient === a.id && record.caller === args.to)
          )
        )
          return Response.json({ ok: true });
        const [ended] = await db
          .update(callRecords)
          .set({ status: sql`case when ${callRecords.answered} is null then 'Missed' else 'Ended' end`, ended: now })
          .where(and(eq(callRecords.id, args.call), isNull(callRecords.ended)))
          .returning({ status: callRecords.status });
        missed = ended?.status === 'Missed' && record.caller === a.id;
        if (missed) {
          // A closed client cannot add its own call history entry.
          const entry = { id: args.call, person: a.id, type: 'missed', at: now, seconds: 0 };
          await db
            .update(accounts)
            .set({
              desk: sql`jsonb_set(${accounts.desk}, '{calls}', ${JSON.stringify([entry])}::jsonb || coalesce(${accounts.desk}->'calls', '[]'::jsonb))`,
            })
            .where(
              and(
                eq(accounts.id, args.to),
                sql`not (${accounts.desk}->'calls' @> ${JSON.stringify([{ id: args.call }])}::jsonb)`,
              ),
            );
        }
      }
      await db.delete(signals).where(lt(signals.at, now - 50000));
      await db.insert(signals).values({ ...args, from: a.id, at: now });
      await refresh(args.to, a.id);
      if (args.type === 'ring' || missed)
        after(() =>
          notifyDevices(args.to, {
            category: 'Calls',
            kind: missed ? 'missed' : 'ring',
            call: args.call,
            from: a.id,
          }),
        );
    } else if (body.op === 'publish') {
      assertScope(a, 'Moments');
      const p = valid(postSchema, body.post);
      if (p.audience === 'public' && (!p.story || a.desk.privateAccount))
        throw new HttpError('Public stories require a public account.');
      await verifyPublicImage(a.id, p.pic);
      await db.delete(moments).where(and(lt(moments.created, now - dayMs), eq(moments.highlighted, false)));
      await db.insert(moments).values({
        id: p.id,
        owner: a.id,
        created: now,
        post: { ...p, at: now, by: a.id, hearts: [], comments: [], count: 0 },
      });
    } else if (body.op === 'moment') {
      if (body.change !== 'delete') assertScope(a, 'Moments');
      valid(z.enum(['like', 'comment', 'highlight', 'delete']), body.change);
      const id = valid(z.uuid(), body.id);
      await db.transaction(async (tx) => {
        const [row] = await tx.select().from(moments).where(eq(moments.id, id)).for('update');
        if (!row || (!row.highlighted && now - row.created >= dayMs))
          throw new HttpError('This moment has expired.', 404);
        const p = row.post;
        if (row.owner !== a.id) {
          if (body.change === 'delete' || body.change === 'highlight') throw new HttpError('Unavailable.', 403);
          const member = (await feed(a, id)).length;
          if (!member) throw new HttpError('Unavailable.', 403);
        }
        if (body.change === 'delete' && row.owner === a.id) {
          await tx.delete(moments).where(eq(moments.id, id));
          return;
        }
        if (body.change === 'highlight' && row.owner === a.id) p.highlighted = !p.highlighted;
        if (body.change === 'like')
          p.hearts = p.hearts.includes(a.id) ? p.hearts.filter((v) => v !== a.id) : [...p.hearts, a.id];
        if (body.change === 'comment')
          p.comments.push({
            id: crypto.randomUUID(),
            by: a.id,
            text: valid(z.string().trim().min(1).max(500), body.text),
          });
        await tx.update(moments).set({ post: p, highlighted: !!p.highlighted }).where(eq(moments.id, id));
      });
    } else throw new HttpError('Invalid request.');
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
