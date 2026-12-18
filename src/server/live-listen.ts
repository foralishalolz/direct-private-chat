import { z } from 'zod';
import { pool } from '@/db';
import type { DraftFrame } from '@/lib/model';
import { HttpError, requireAccount, assertScope } from './access';
import { subscribe } from './events';
import { valid } from './validation';

// A bounded, foreground-only alternative for networks that buffer event streams.
// Never write packets to a table or keep a mailbox after the request ends.
export async function listenForDraft(owner: string, body: unknown, signal: AbortSignal) {
  const { peer, sid } = valid(z.object({ peer: z.uuid(), sid: z.uuid() }), body);
  const allowed = async () => {
    const result = await pool.query(
      `select 1 from bkcho.conversations c join bkcho.accounts p on p.id=$2::uuid
       where c.a=least($1::uuid,$2::uuid) and c.b=greatest($1::uuid,$2::uuid)
       and c.room#>>'{consent,sid}'=$3 and c.room#>>'{consent,accepted}'='true'
       and not (p.blocked ? $1::text) and not p.banned and p.username is not null`,
      [owner, peer, sid],
    );
    if (!result.rowCount) throw new HttpError('Live Mode ended.', 409);
  };
  await allowed();
  const frames: DraftFrame[] = [];
  let finish!: () => void;
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let grace: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = await subscribe(owner, {
    send(event) {
      if (event.type === 'consent' && event.by === peer && event.consent?.sid !== sid) return finish();
      if (event.type !== 'draft' || event.by !== peer || event.sid !== sid || frames.length >= 32) return;
      frames.push(event);
      grace ??= setTimeout(finish, 22);
    },
    close: finish,
  });
  const timer = setTimeout(finish, 6000);
  signal.addEventListener('abort', finish, { once: true });
  try {
    if (!signal.aborted) await done;
  } finally {
    clearTimeout(timer);
    clearTimeout(grace);
    signal.removeEventListener('abort', finish);
    unsubscribe();
  }
  if (!frames.length || signal.aborted) return [];
  const current = await requireAccount();
  assertScope(current, 'Messages');
  if (current.id !== owner || current.blocked.includes(peer)) throw new HttpError('Unavailable.', 403);
  await allowed();
  return frames;
}
