import { pool } from '@/db';
import { editPacks } from '@/server/packs';
import { customStamp, tokenFor } from '@/lib/stickers';
import { check, requireAccount, fail, HttpError, assertScope } from '@/server/access';
import { packSchema, valid } from '@/server/validation';
import { z } from 'zod';

export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount();
    const rows = a.desk.stickerPacks ?? [];
    return Response.json(rows, { headers: { 'Cache-Control': 'private, no-store' } });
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
    const [pack] = await editPacks(a.id, (packs) => {
      const existing = packs.find((p) => p.name === name && p.items.join(',') === items.join(','));
      if (!existing && packs.length >= 150) throw new HttpError('Remove an old pack to save another.');
      return [existing ?? { name, items, id: crypto.randomUUID() }, ...packs.filter((p) => p !== existing)];
    });
    return Response.json(pack);
  } catch (e) {
    return fail(e);
  }
}
