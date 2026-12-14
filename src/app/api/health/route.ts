import { db } from '@/db';
import { sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await db.execute(
      sql`select 1 from bkcho.accounts a, bkcho.app_sessions s, bkcho.conversations c where false`,
    );
    return Response.json({ ok: true, release: '2.32.1' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
