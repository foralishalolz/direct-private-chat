import { pushConfig } from '@/server/push';
import { db } from '@/db';
import { sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await db.execute(
      sql`select 1 from bkcho.account_recovery recovery, bkcho.auth_windows aw, bkcho.web_push_devices dev, bkcho.accounts a, bkcho.app_sessions s, bkcho.conversations c, bkcho.history h, bkcho.friends f, bkcho.chat_members cm, bkcho.chat_groups cg,bkcho.chat_posts cp, bkcho.stickers t, bkcho.banner_media b where false`,
    );
    // Validate the deployed role's access without reading a single account.
    const importedSignInReady =
      process.env.LEGACY_SUPABASE_URL && process.env.LEGACY_SUPABASE_KEY
        ? await db
            .execute(
              sql`select u.id,u.email,u.email_confirmed_at,u.deleted_at,u.banned_until,
            u.is_anonymous,u.is_sso_user,f.user_id,f.status,extensions.crypt('',u.encrypted_password) is not null
          from auth.users u, auth.mfa_factors f where false`,
            )
            .then(
              () => true,
              () => false,
            )
        : undefined;
    return Response.json(
      {
        ok: true,
        pushConfigured: !!pushConfig(),
        importedSignInReady,
        release: '2.62.0',
        revision: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
