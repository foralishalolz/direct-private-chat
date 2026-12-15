import { db } from '@/db';
import { appStatus } from '@/db/schema';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [status] = await db.select().from(appStatus).where(eq(appStatus.id, 1));
    
    return Response.json(
      {
        mode: status?.mode || 'online',
        title: status?.title || null,
        message: status?.message || null,
        updatedAt: status?.updatedAt || Date.now(),
      },
      { headers: { 'Cache-Control': 'no-store, max-age=30' } }
    );
  } catch {
    return Response.json(
      { mode: 'online', title: null, message: null, updatedAt: Date.now() },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
