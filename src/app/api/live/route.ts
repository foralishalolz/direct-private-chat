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
    check(req, 12000);
    const a = await requireAccount();
    assertScope(a, 'Live Draw');
    assertScope(a, 'Messages');
    const data = valid(frame, await req.json());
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
    const encoder = new TextEncoder();
    let dispose = () => {};
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        let unsubscribe: (() => void) | undefined;
        const recycle = setTimeout(() => close(), 260000);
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
        const send = (e: StreamEvent) => {
          if (closed) return;
          if ((controller.desiredSize ?? 0) < -50) {
            close();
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
          write('retry: 1250\n: live');
          ping = setInterval(async () => {
            try {
              if ((await session())?.account !== a.id) {
                close();
                return;
              }
              write(': keep-alive');
            } catch {
              close();
            }
          }, 18000);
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
