import { sameOriginForm } from '@/server/native-form';
import { account, check, fail, HttpError } from '@/server/access';
import { newBackup } from '@/server/recovery';
import { enter } from '@/server/entry';

function backToApp(query: string) {
  return new Response(null, {
    status: 303,
    headers: { Location: '/?' + query, 'Cache-Control': 'private, no-store' },
  });
}

async function readForm(req: Request) {
  const fields = await sameOriginForm(req);
  const username = String(fields.get('username') ?? '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  return {
    op: fields.get('op'),
    username,
    email: fields.get('email'),
    password: fields.get('password'),
    profile: { name: fields.get('name'), username, pic: '', bio: '' },
  };
}

export async function POST(req: Request) {
  const native = req.headers.get('content-type')?.split(';')[0] === 'application/x-www-form-urlencoded';
  let mode: 'login' | 'register' | undefined;
  try {
    if (!native) check(req, 8192);
    const body = native ? await readForm(req) : await req.json();
    if (body?.op !== 'login' && body?.op !== 'register') throw new HttpError('Invalid request.');
    mode = body.op;
    const backup = !native && mode === 'register' ? newBackup() : undefined;
    await enter(await account(true), body, backup?.hash);
    // Load the inbox only on the next page, never as a second copy in the login response.
    return native
      ? backToApp('entered=1')
      : Response.json({ ok: true, code: backup?.code }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const response = fail(error);
    // Keep credentials and error details out of the URL.
    return native && mode ? backToApp('auth=' + mode + '&issue=' + response.status) : response;
  }
}
