import { pool } from '@/db';
import { check, fail, HttpError, requireAccount } from '@/server/access';
import { visibleProfiles } from '@/server/visibility';
import { real } from '@/lib/model';
import sharp from 'sharp';
const limit = 3 * 1024 * 1024;
export async function POST(req: Request) {
  try {
    check(req, limit);
    const a = await requireAccount();
    if (!a.password) throw new HttpError('Sign in to create banners.', 403);
    const mime = req.headers.get('Content-Type')?.split(';')[0];
    const bytes = Buffer.from(await req.arrayBuffer());
    if (bytes.length > limit || bytes.length < 44) throw new HttpError('Invalid banner file.');
    if (mime === 'image/jpeg') {
      const source = new URL(req.url).searchParams.get('source') === '1';
      const info = await sharp(bytes, {
        limitInputPixels: source ? 1800 * 1800 : 1200 * 400,
      })
        .metadata()
        .catch(() => null);
      if (
        !info ||
        info.format !== 'jpeg' ||
        !info.width ||
        !info.height ||
        (source ? Math.max(info.width, info.height) > 1800 : info.width !== 1200 || info.height !== 400)
      )
        throw new HttpError(source ? 'Choose an image up to 1800 pixels per side.' : 'Use a 1200 × 400 image.');
    } else if (
      mime !== 'audio/wav' ||
      bytes.toString('ascii', 0, 4) !== 'RIFF' ||
      bytes.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
      bytes.readUInt16LE(20) !== 1 ||
      bytes.readUInt16LE(22) !== 1 ||
      bytes.readUInt32LE(24) !== 22050 ||
      bytes.readUInt16LE(34) !== 16 ||
      bytes.toString('ascii', 36, 40) !== 'data' ||
      bytes.readUInt32LE(40) !== bytes.length - 44 ||
      bytes.length > 30 * 44100 + 44
    )
      throw new HttpError('Choose a music clip of up to 30 seconds.');
    await pool.query(
      `delete from bkcho.banner_media m where owner=$1 and created<now()-interval '1 day' and not exists(select 1 from bkcho.accounts a where a.id=$1 and a.desk->'profileBanners' @> jsonb_build_array(jsonb_build_object('asset',m.id::text)))`,
      [a.id],
    );
    const {
      rows: [row],
    } = await pool.query('insert into bkcho.banner_media(owner,mime,bytes) values($1,$2,$3) returning id', [
      a.id,
      mime,
      bytes,
    ]);
    return Response.json(row);
  } catch (e) {
    return fail(e);
  }
}
export async function GET(req: Request) {
  try {
    check(req);
    const a = await requireAccount();
    const q = new URL(req.url).searchParams,
      owner = q.get('owner') || '',
      id = q.get('id') || '';
    const unavailable = new HttpError('Banner unavailable.', 404);
    if (!real(owner) || !real(id)) throw unavailable;
    const p = (await visibleProfiles(a.id, [owner])).get(owner);
    const card = p?.profileBanners?.find((b) => b.asset === id);
    const original = q.get('edit') === '1';
    if (!card || (original && owner !== a.id)) throw unavailable;
    const {
      rows: [media],
    } = await pool.query<{ bytes: Buffer; mime: string }>(
      'select mime,bytes from bkcho.banner_media where owner=$1 and id=$2',
      [owner, id],
    );
    if (!media) throw unavailable;
    // Store the full normalized source for owner-only re-cropping. Guests receive
    // exactly the published framing, never the uncropped original.
    if (card.kind === 'image' && card.crop && !original) {
      const info = await sharp(media.bytes).metadata();
      const width = info.width!,
        height = info.height!;
      const { zoom, x, y } = card.crop;
      const scale = Math.max(1200 / width, 400 / height) * zoom;
      const w = Math.max(1, Math.min(width, Math.round(1200 / scale)));
      const h = Math.max(1, Math.min(height, Math.round(400 / scale)));
      media.bytes = await sharp(media.bytes)
        .extract({
          left: Math.max(0, Math.min(width - w, Math.round(((width - w) * x) / 100))),
          top: Math.max(0, Math.min(height - h, Math.round(((height - h) * y) / 100))),
          width: w,
          height: h,
        })
        .resize(1200, 400, { fit: 'fill' })
        .jpeg({ quality: 88 })
        .toBuffer();
    }
    const size = media.bytes.length;
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
    const start = range ? Number(range[1]) : 0,
      end = range?.[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (end < start)
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': 'bytes */' + size },
      });
    const headers = new Headers({
      'Content-Type': media.mime,
      'Cache-Control': 'private, no-store',
      'Content-Length': String(end + 1 - start),
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'none'",
    });
    if (range) headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    return new Response(new Uint8Array(media.bytes.subarray(start, end + 1)), {
      status: range ? 206 : 200,
      headers,
    });
  } catch (e) {
    return fail(e);
  }
}
