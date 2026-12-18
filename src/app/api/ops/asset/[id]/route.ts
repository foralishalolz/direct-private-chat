import { and, eq, gt, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { accounts, moments, media } from '@/db/schema';
import { authorize } from '@/server/operations';
import { check, fail, HttpError } from '@/server/access';
import { dayMs, real } from '@/lib/model';

// Only current profile and visible Moment imagery is available for moderation previews.
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    check(req);
    await authorize();
    const { id } = await context.params;
    if (!real(id)) throw new HttpError('Invalid image.', 404);
    const url = '/api/media/' + id;
    const [profile] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.pic, url)).limit(1);
    const [post] = await db
      .select({ owner: moments.owner })
      .from(moments)
      .where(
        and(
          sql`${moments.post}->>'pic'=${url}`,
          or(gt(moments.created, Date.now() - dayMs), eq(moments.highlighted, true)),
        ),
      )
      .limit(1);
    if (!post && !profile) throw new HttpError('Image unavailable.', 404);
    const [m] = await db
      .select()
      .from(media)
      .where(and(eq(media.id, id), eq(media.once, false), eq(media.share, true)));
    if (
      !m ||
      !(m.owner === profile?.id || m.owner === post?.owner) ||
      !m.mime.replace(/^avatar:/, '').startsWith('image/')
    )
      throw new HttpError('Image unavailable.', 404);
    return new Response(new Uint8Array(m.bytes), {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Type': m.mime.replace(/^avatar:/, ''),
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'none'",
      },
    });
  } catch (e) {
    return fail(e);
  }
}
