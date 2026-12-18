import { pool } from '@/db';
import { editPacks } from '@/server/packs';
import { customStamp, tokenFor } from '@/lib/stickers';
import { check, requireAccount, fail, HttpError, assertScope } from '@/server/access';
import { packSchema, valid } from '@/server/validation';
import { z } from 'zod';
import type { Desk, Room } from '@/lib/model';
import type { Account } from '@/server/access';

// Authorize one exact received message and save its pack in a single transaction.
// No client-supplied source asset IDs are trusted.
async function collect(a: Account, source: { peer: string; id: string }) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const {
      rows: [owner],
    } = await c.query<{ desk: Desk; blocked: string[] }>(
      'select desk,blocked from bkcho.accounts where id=$1 for update',
      [a.id],
    );
    const {
      rows: [sender],
    } = await c.query<{ blocked: string[] }>('select blocked from bkcho.accounts where id=$1', [source.peer]);
    const {
      rows: [chat],
    } = await c.query<{ room: Room }>(
      'select room from bkcho.conversations where a=$1 and b=$2',
      [a.id, source.peer].sort(),
    );
    if (!owner || !sender || !chat || owner.blocked.includes(source.peer) || sender.blocked.includes(a.id))
      throw new HttpError('Sticker pack unavailable.', 404);
    const since = Math.max(chat.room.cleared?.[a.id] || 0, owner.desk.prefs[source.peer]?.cleared || 0);
    const letter = chat.room.letters.find(
      (m) => m.id === source.id && m.by === source.peer && m.kind === 'pack' && m.at > since && !m.ephemeral,
    );
    if (!letter?.bundle || owner.desk.hidden?.[source.peer]?.includes(source.id))
      throw new HttpError('Sticker pack unavailable.', 404);
    const { name, items } = valid(packSchema, letter.bundle);
    const custom = items.filter((v) => customStamp.test(v));
    const copies = new Map<string, string>();
    if (custom.length) {
      const { rows } = await c.query<{
        source: string;
        id: string;
        mime: string;
      }>(
        `with sources as materialized (
          select s.* from bkcho.stickers s where owner=$2 and id=any($3::uuid[]) and kind='sticker'
          and octet_length(bytes)=size
        ), plan as materialized (
          select s.id as source,s.mime,coalesce(existing.id,gen_random_uuid()) as id,existing.id is null as new
          from sources s left join lateral (
            select t.id from bkcho.stickers t where t.owner=$1 and t.saved and t.kind=s.kind
              and t.mime=s.mime and t.size=s.size and t.bytes=s.bytes limit 1
          ) existing on true
        ), copied as (
          insert into bkcho.stickers(id,owner,name,kind,mime,size,bytes)
          select p.id,$1,s.name,s.kind,s.mime,s.size,s.bytes from plan p join sources s on s.id=p.source where p.new
          returning id
        )
        select source,id,mime from plan`,
        [a.id, source.peer, custom.map((v) => v.slice(2))],
      );
      for (const row of rows) copies.set(tokenFor({ id: row.source, mime: row.mime }), tokenFor(row));
      if (custom.some((v) => !copies.has(v))) throw new HttpError('Some stickers are unavailable.', 404);
    }
    const mapped = [...new Set(items.map((v) => copies.get(v) || v))];
    const packs = owner.desk.stickerPacks ?? [];
    const existing = packs.find((p) => p.name === name && p.items.join(',') === mapped.join(','));
    if (!existing && packs.length >= 150) throw new HttpError('Remove an old pack to save another.');
    const pack = existing || { id: crypto.randomUUID(), name, items: mapped };
    await c.query("update bkcho.accounts set desk=jsonb_set(desk,'{stickerPacks}',$2::jsonb) where id=$1", [
      a.id,
      JSON.stringify([pack, ...packs.filter((p) => p.id !== pack.id)]),
    ]);
    await c.query('commit');
    return pack;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount();
    const rows = a.desk.stickerPacks ?? [];
    return Response.json(rows, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    check(req, 5000);
    const a = await requireAccount(),
      body = await req.json();
    if (body.remove) {
      const id = valid(z.uuid(), body.remove);
      await editPacks(a.id, (packs) => packs.filter((p) => p.id !== id));
      return Response.json({ ok: true });
    }
    assertScope(a, 'Messages');
    if (body.collect) {
      const source = valid(z.object({ peer: z.uuid(), id: z.uuid() }), body.collect);
      if (source.peer === a.id) throw new HttpError('Choose a received sticker pack.');
      return Response.json(await collect(a, source));
    }
    const { name, items } = valid(packSchema, body);
    const tokens = items.filter((v) => customStamp.test(v));
    if (tokens.length) {
      const { rows } = await pool.query<{ id: string; mime: string }>(
        "select id,mime from bkcho.stickers where owner=$1 and saved and kind='sticker' and size=octet_length(bytes) and id=any($2::uuid[])",
        [a.id, tokens.map((v) => v.slice(2))],
      );
      const available = new Set(rows.map(tokenFor));
      if (tokens.some((t) => !available.has(t)))
        throw new HttpError('Choose saved stickers from your own collection.', 403);
    }
    const editId = body.id ? valid(z.uuid(), body.id) : undefined;
    const [pack] = await editPacks(a.id, (packs) => {
      const existing = packs.find((p) =>
        editId ? p.id === editId : p.name === name && p.items.join(',') === items.join(','),
      );
      if (editId && !existing) throw new HttpError('Sticker pack unavailable.', 404);
      if (!existing && packs.length >= 150) throw new HttpError('Remove an old pack to save another.');
      return [{ name, items, id: existing?.id || crypto.randomUUID() }, ...packs.filter((p) => p !== existing)];
    });
    return Response.json(pack);
  } catch (e) {
    return fail(e);
  }
}
