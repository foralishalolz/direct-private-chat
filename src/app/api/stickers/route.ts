import { placementOwner } from '@/lib/stickers';
import { editPacks } from '@/server/packs';
import { pool } from '@/db';
import { check, requireAccount, fail, HttpError, assertScope, type Account } from '@/server/access';
import { dayMs, real, type Room } from '@/lib/model';
import { tokenFor, stickerTypes, chunkSize, stickerLimit, type StickerItem } from '@/lib/stickers';

function missing(): never {
  throw new HttpError('Sticker unavailable.', 404);
}
async function visible(a: Account, id: string) {
  if (!real(id)) missing();
  const {
    rows: [item],
  } = await pool.query<StickerItem & { owner: string; size: number; blocked: string[] }>(
    'select s.owner,s.id,s.name,s.kind,s.mime,s.size,a.blocked from bkcho.stickers s join bkcho.accounts a on a.id=s.owner where s.id=$1 and octet_length(s.bytes)=s.size',
    [id],
  );
  if (!item) missing();
  const { owner } = item;
  if (owner === a.id) return item;
  if (a.blocked.includes(owner) || item.blocked.includes(a.id)) missing();
  const {
    rows: [chat],
  } = await pool.query<{ room: Room }>(
    'select room from bkcho.conversations where a=$1 and b=$2',
    [a.id, owner].sort(),
  );
  if (!chat) missing();
  const { room } = chat,
    token = tokenFor(item);
  const since = Math.max(room.cleared?.[a.id] || 0, a.desk.prefs[owner]?.cleared || 0);
  const inChat = room.letters.some(
    (m) =>
      m.at > since &&
      (!m.ephemeral || m.at > Date.now() - dayMs) &&
      ((m.by === owner && m.kind === 'pack' && m.bundle?.items.includes(token)) ||
        (m.by === owner && m.kind === 'sticker' && m.sticker === token) ||
        m.reactions?.[owner] === token ||
        Object.entries(m.placements || {}).some(([key, p]) => placementOwner(key) === owner && p.value === token)),
  );
  if (!inChat && !room.drawing.some((s) => s.by === owner && s.tool === 'Emoji' && s.stamp === token)) missing();
  return item;
}
const fields = 'id,name,kind,mime';
export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount(),
      id = new URL(req.url).searchParams.get('asset');
    if (!id) {
      const { rows } = await pool.query(
        `select ${fields} from bkcho.stickers where owner=$1 and saved and octet_length(bytes)=size order by created desc`,
        [a.id],
      );
      return Response.json(rows, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }
    const { size, mime } = await visible(a, id);
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
    const start = range ? Number(range[1]) : 0,
      end = range?.[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start > end)
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': 'bytes */' + size },
      });
    // Sticker files are immutable. Recheck authorization before every reuse.
    const etag = '"sticker-' + id + '"';
    const cache = {
      'Cache-Control': 'private, no-cache',
      ETag: etag,
      Vary: 'Cookie',
    };
    if (!range && req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: cache });
    const headers = new Headers({
      ...cache,
      'Accept-Ranges': 'bytes',
      'Content-Type': mime,
      'Content-Length': String(end - start + 1),
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'none'",
    });
    if (range) headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    const {
      rows: [file],
    } = await pool.query<{ chunk: Buffer }>(
      'select substring(bytes from $2 for $3) as chunk from bkcho.stickers where id=$1',
      [id, start + 1, end - start + 1],
    );
    if (!file) missing();
    return new Response(new Blob([new Uint8Array(file.chunk)]).stream(), {
      status: range ? 206 : 200,
      headers,
    });
  } catch (e) {
    return fail(e);
  }
}
function matches(mime: string, b: Buffer) {
  const head = b.subarray(0, 12).toString('latin1');
  switch (mime) {
    case 'image/png':
    case 'image/apng':
      return head.startsWith('\x89PNG\r\n\x1a\n');
    case 'image/gif':
      return /^GIF8[79]a/.test(head);
    case 'image/webp':
      return head.startsWith('RIFF') && head.endsWith('WEBP');
    case 'image/jpeg':
      return head.startsWith('\xff\xd8\xff');
    case 'video/webm':
      return head.startsWith('\x1a\x45\xdf\xa3');
    case 'video/quicktime':
    case 'video/mp4':
      return head.slice(4, 8) === 'ftyp';
    default:
      return false;
  }
}
export async function POST(req: Request) {
  try {
    check(req, chunkSize);
    const a = await requireAccount(),
      q = new URL(req.url).searchParams;
    if (!a.password) throw new HttpError('Sign in to save stickers.', 403);
    const remove = q.get('remove');
    if (remove) {
      if (!real(remove)) missing();
      // Removing an item should not leave broken pack entries.
      await editPacks(a.id, (packs) =>
        packs
          .map((p) => ({
            ...p,
            items: p.items.filter((v) => v.slice(2) !== remove),
          }))
          .filter((p) => p.items.length),
      );
      // Keep any sent originals so that removing a shortcut never breaks a message.
      await pool.query('delete from bkcho.stickers where id=$1 and owner=$2 and not used', [remove, a.id]);
      await pool.query('update bkcho.stickers set saved=false where id=$1 and owner=$2', [remove, a.id]);
      return Response.json({ ok: true });
    }
    assertScope(a, 'Messages');
    if (q.has('copy')) {
      const source = await visible(a, q.get('copy') || '');
      // Reuse the recipient's saved copy on repeat taps. No file download needed.
      const {
        rows: [saved],
      } = await pool.query<StickerItem>(
        'select ' +
          fields +
          ' from bkcho.stickers where owner=$1 and kind=$2 and saved and size=$3 and mime=$4 and bytes=(select bytes from bkcho.stickers where id=$5) limit 1',
        [a.id, source.kind, source.size, source.mime, source.id],
      );
      if (saved) return Response.json(saved);
      const {
        rows: [item],
      } = await pool.query<StickerItem>(
        'insert into bkcho.stickers(owner,name,kind,mime,size,bytes) select $1,name,kind,mime,size,bytes from bkcho.stickers where id=$2 returning ' +
          fields,
        [a.id, source.id],
      );
      if (!item) missing();
      return Response.json(item);
    }
    if (q.has('batch')) {
      const batchKind = q.get('kind') === 'emoji' ? 'emoji' : 'sticker';
      if (
        !req.headers.get('content-type')?.startsWith('multipart/form-data') ||
        !Number(req.headers.get('content-length'))
      )
        throw new HttpError('Invalid sticker batch.');
      const files = (await req.formData()).getAll('sticker');
      if (!files.length || files.length > 24) throw new HttpError('Choose up to 24 stickers per request.');
      const values: unknown[] = [a.id, batchKind],
        tuples: string[] = [];
      let skipped = 0;
      for (const file of files) {
        if (typeof file === 'string' || !file.size || !stickerTypes.includes(file.type)) {
          skipped++;
          continue;
        }
        const bytes = Buffer.from(await file.arrayBuffer());
        if (!matches(file.type, bytes)) {
          skipped++;
          continue;
        }
        const n = values.length;
        values.push(
          file.name
            .replace(/\.[^.]+$/, '')
            .trim()
            .slice(0, 40) || 'Sticker',
          file.type,
          bytes.length,
          bytes,
        );
        tuples.push(`($1,$${n + 1},$2,$${n + 2},$${n + 3},$${n + 4})`);
      }
      if (!tuples.length) return Response.json({ saved: [], skipped });
      const { rows } = await pool.query(
        `insert into bkcho.stickers(owner,name,kind,mime,size,bytes) values ${tuples.join(',')} returning ${fields}`,
        values,
      );
      return Response.json({ saved: rows, skipped });
    }
    const id = q.get('upload'),
      kind = q.get('kind'),
      name = q.get('name')?.trim(),
      size = Number(q.get('size')),
      offset = Number(q.get('offset'));
    const mime = req.headers.get('content-type')?.split(';')[0] || '';
    if (!name || name.length > 40 || !['emoji', 'sticker'].includes(kind || '') || !stickerTypes.includes(mime))
      throw new HttpError('Choose a photo, GIF or video and give it a name.');
    const bytes = Buffer.from(await req.arrayBuffer());
    if (
      !Number.isSafeInteger(size) ||
      !Number.isSafeInteger(offset) ||
      size > stickerLimit ||
      offset < 0 ||
      !bytes.length ||
      bytes.length > chunkSize ||
      offset + bytes.length > size
    )
      throw new HttpError('Choose a file up to 20 MB.');
    if (id) {
      if (!real(id) || !offset) missing();
      const {
        rows: [item],
      } = await pool.query(
        `update bkcho.stickers set bytes=bytes || $1::bytea where id=$2 and owner=$3 and size=$4 and mime=$5 and octet_length(bytes)=$6 and saved returning ${fields}`,
        [bytes, id, a.id, size, mime, offset],
      );
      if (!item) throw new HttpError('Upload interrupted. Please retry.', 409);
      return Response.json(item);
    }
    if (offset || !matches(mime, bytes)) throw new HttpError('Invalid image or video.');
    await pool.query(
      "delete from bkcho.stickers where owner=$1 and created<now()-interval '1 day' and size>octet_length(bytes)",
      [a.id],
    );
    const {
      rows: [item],
    } = await pool.query(
      `insert into bkcho.stickers(owner,name,kind,mime,size,bytes) values($1,$2,$3,$4,$5,$6) returning ${fields}`,
      [a.id, name, kind, mime, size, bytes],
    );
    return Response.json(item);
  } catch (e) {
    return fail(e);
  }
}
