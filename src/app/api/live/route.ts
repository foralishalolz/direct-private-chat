import { listenForDraft } from '@/server/live-listen';
import { consent, relay } from '@/server/drafts';
import { db } from '@/db';
import { sessions } from '@/db/schema';
import { and, eq, gt } from 'drizzle-orm';
import { customStamp } from '@/lib/stickers';
import { z } from 'zod';
import { check, fail, HttpError, requireAccount, assertScope, session } from '@/server/access';
import { visibleProfiles } from '@/server/visibility';
import { eligible } from '@/server/live';
import { emit, subscribe } from '@/server/events';
import { stroke, valid } from '@/server/validation';
import type { StreamEvent } from '@/lib/model';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const frame = z.object({
  peer: z.uuid(),
  active: z.boolean(),
  seq: z.number().int().nonnegative(),
  stroke: stroke
    .extend({
      points: z
        .array(z.array(z.number().min(-1).max(2)).length(2))
        .min(1)
        .max(232),
    })
    .optional(),
});

export async function POST(req: Request) {
  try {
    check(req, 44000);
    const a = await requireAccount();
    const body = await req.json();
    if (body.owner && body.owner !== a.id) throw new HttpError('Session changed.', 403);
    if (body.op === 'consent') return Response.json({ consent: await consent(a, body) });
    assertScope(a, 'Messages');
    if (body.op === 'listen') {
      if (a.blocked.includes(body.peer)) throw new HttpError('Unavailable.', 403);
      return Response.json(
        { frames: await listenForDraft(a.id, body, req.signal) },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    if (body.op === 'draft') {
      await relay(a, body);
      return Response.json({ ok: true });
    }
    assertScope(a, 'Live Draw');
    const data = valid(frame, body);
    await eligible(a, data.peer);
    const path = data.stroke;
    // A custom asset is visible to this peer only after the stroke commits.
    if (path?.stamp && customStamp.test(path.stamp)) return Response.json({ ok: true });
    if (path) path.points = path.points.map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)]);
    await emit(data.peer, {
      type: 'ink',
      by: a.id,
      active: data.active,
      seq: data.seq,
      person: !path
        ? {
            id: a.id,
            username: a.username!,
            name: a.name,
            pic: (await visibleProfiles(data.peer, [a.id])).get(a.id)?.pic || '',
          }
        : undefined,
      stroke: path ? { ...path, by: a.id } : undefined,
    });
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount();
    if (!a.password) throw new HttpError('Sign in to connect.', 403);
    // The shared PostgreSQL listener may run in a different request context.
    // Bind each connection to the browser session captured when opening the stream.
    const identity = await session();
    if (!identity || identity.account !== a.id) throw new HttpError('Sign in to connect.', 403);
    async function validConnection() {
      const rows = await db
        .select({ owner: sessions.account })
        .from(sessions)
        .where(and(eq(sessions.hash, identity!.hash), eq(sessions.staff, false), gt(sessions.expires, Date.now())));
      return rows[0]?.owner === a.id;
    }
    const encoder = new TextEncoder();
    let dispose = () => {};
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        let unsubscribe: (() => void) | undefined;
        const recycle = setTimeout(() => {
          write('event: rotate\ndata: 1');
          close();
        }, 260000);
        let ping: ReturnType<typeof setInterval> | undefined;
        const write = (line: string) => {
          if (!closed) controller.enqueue(encoder.encode(line + '\n\n'));
        };
        const close = () => {
          if (closed) return;
          closed = true;
          unsubscribe?.();
          clearInterval(ping);
          clearTimeout(recycle);
          req.signal.removeEventListener('abort', close);
          try {
            controller.close();
          } catch {}
        };
        dispose = close;
        req.signal.addEventListener('abort', close, { once: true });
        // Share a session check among concurrent events, preserving arrival order.
        // A burst must not exhaust the pool or overtake an earlier message.
        let verifying = false;
        let pending: StreamEvent[] = [];
        const flush = async () => {
          verifying = true;
          try {
            while (!closed && pending.length) {
              const batch = pending;
              pending = [];
              if (!(await validConnection())) {
                close();
                return;
              }
              for (const frame of batch) write('data: ' + JSON.stringify(frame));
            }
          } catch {
            close();
          } finally {
            verifying = false;
          }
        };
        const send = (e: StreamEvent) => {
          if (closed) return;
          if ((controller.desiredSize ?? 0) < -50) {
            close();
            return;
          }
          if (e.type === 'message' || e.type === 'sendAck' || e.type === 'draft' || e.type === 'consent') {
            if (pending.length > 256) {
              close();
              return;
            }
            pending.push(e);
            if (!verifying) void flush();
            return;
          }
          write('data: ' + JSON.stringify(e));
          if (e.type === 'access' || (e.type === 'gone' && e.by === a.id)) close();
        };
        try {
          unsubscribe = await subscribe(a.id, { send, close });
          if (closed || req.signal.aborted) {
            unsubscribe();
            close();
            return;
          }
          write('retry: 650\nevent: ready\ndata: 1');
          ping = setInterval(async () => {
            try {
              if (!(await validConnection())) {
                close();
                return;
              }
              write('event: pulse\ndata: 1');
            } catch {
              close();
            }
          }, 6500);
        } catch {
          close();
        }
      },
      cancel() {
        dispose();
      },
    });
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'private, no-store, no-transform',
        'X-Accel-Buffering': 'no',
        Connection: 'keep-alive',
      },
    });
  } catch (e) {
    return fail(e);
  }
}
