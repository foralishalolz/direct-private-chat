import { account, check, fail, HttpError } from '@/server/access';
import { enter } from '@/server/entry';

function backToApp(query: string) {
  return new Response(null, {
    status: 303,
    headers: { Location: '/?' + query, 'Cache-Control': 'private, no-store' },
  });
}

// A regular form post must work even if the browser never runs the page scripts.
// Keep the JSON session API separate and accept only same-origin account forms here.
async function readForm(req: Request) {
  const origin = req.headers.get('origin');
  // With no-referrer, native form submissions can have Origin: null.
  if (
    req.headers.get('sec-fetch-site') !== 'same-origin' ||
    (origin && origin !== 'null' && origin !== new URL(req.url).origin && origin !== process.env.APP_ORIGIN)
  )
    throw new HttpError('Invalid origin.', 403);
  const length = Number(req.headers.get('content-length'));
  if (!Number.isInteger(length) || length < 1 || length > 8192) throw new HttpError('Invalid request size.', 413);
  const fields = await req.formData();
  const username = String(fields.get('username') ?? '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  return {
    op: fields.get('op'),
    username,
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
    await enter(await account(true), body);
    // Load the inbox only on the next page, never as a second copy in the login response.
    return native ? backToApp('entered=1') : Response.json({ ok: true });
  } catch (error) {
    const response = fail(error);
    // Keep credentials and error details out of the URL.
    return native && mode ? backToApp('auth=' + mode + '&issue=' + response.status) : response;
  }
}
