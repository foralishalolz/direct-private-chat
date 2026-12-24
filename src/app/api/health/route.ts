import { pushConfig } from '@/server/push';
import { db } from '@/db';
import { sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await db.execute(
      sql`select 1 from bkcho.web_push_devices dev, bkcho.accounts a, bkcho.app_sessions s, bkcho.conversations c, bkcho.history h, bkcho.friends f, bkcho.chat_members cm, bkcho.chat_groups cg,bkcho.chat_posts cp, bkcho.stickers t, bkcho.banner_media b where false`,
    );
    return Response.json(
      {
        ok: true,
        pushConfigured: !!pushConfig(),
        release: '2.61.0',
        revision: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
