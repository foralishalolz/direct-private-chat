import { pool } from '@/db';
import { check, fail } from '@/server/access';
import { throttle } from '@/server/recovery';
import { handle, valid } from '@/server/validation';

export async function POST(req: Request) {
  try {
    check(req, 1024);
    await throttle('availability', 40, 60);
    const name = valid(handle, (await req.json())?.username);
    const match = await pool.query('select 1 from bkcho.accounts where username=$1', [name]);
    return Response.json({ available: !match.rowCount }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return fail(e);
  }
}
