import { sameOriginForm } from '@/server/native-form';
import { after } from 'next/server';
import { check, fail, HttpError, requireAccount } from '@/server/access';
import { configure, mailAvailable, options, recover, sendChallenge, throttle, verifyAddress } from '@/server/recovery';
import { handle, valid } from '@/server/validation';

const reply = (body: object) => Response.json(body, { headers: { 'Cache-Control': 'private, no-store' } });

export async function POST(req: Request) {
  try {
    if (req.headers.get('content-type')?.split(';')[0] === 'application/x-www-form-urlencoded') {
      const fields = await sameOriginForm(req);
      if (fields.get('op') !== 'reset') throw new HttpError('Invalid request.');
      let location = '/login';
      try {
        await recover(fields.get('username'), fields.get('code'), fields.get('password'));
      } catch {
        location = '/?auth=forgot&issue=reset';
      }
      return new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'private, no-store' } });
    }
    check(req, 8192);
    const body = await req.json();
    if (body?.op === 'reset') return reply(await recover(body.identifier, body.code, body.password));
    if (body?.op === 'configure') return reply(await configure(body.current, body.email));
    if (body?.op === 'options') return reply(await options(await requireAccount()));
    if (!mailAvailable()) throw new HttpError('Email unavailable.', 503);
    if (body?.op === 'send') {
      const name = valid(handle, body.username);
      await throttle('mail', 6, 900);
      after(async () => {
        try {
          await sendChallenge('reset', name);
        } catch {
          console.error('Recovery email unavailable');
        }
      });
      return reply({ ok: true });
    }
    const a = await requireAccount();
    if (body?.op === 'verify') {
      await verifyAddress(a, body.code);
      return reply(await options(a));
    }
    if (body?.op === 'confirm') {
      await throttle('confirm', 4, 900, a.id);
      if (!(await sendChallenge('verify', a.username!))) throw new HttpError('Wait 90 seconds before resending.', 429);
      return reply({ ok: true });
    }
    throw new HttpError('Invalid request.');
  } catch (e) {
    return fail(e);
  }
}
