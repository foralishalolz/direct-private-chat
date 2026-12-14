import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { requireAccount, check, fail, assertScope } from '@/server/access';
import { eligible } from '@/server/live';
import { valid } from '@/server/validation';

export async function POST(req: Request) {
  try {
    check(req, 1024);
    const a = await requireAccount();
    const { peer } = valid(z.object({ peer: z.uuid() }), await req.json());
    assertScope(a, 'Calls');
    await eligible(a, peer);
    const iceServers: RTCIceServer[] = [{ urls: process.env.STUN_URL || 'stun:stun.l.google.com:19302' }];
    const urls = (process.env.TURN_URLS || '')
      .split(',')
      .map((v) => v.trim())
      .filter((v) => /^turns?:/.test(v));
    if (urls.length && process.env.TURN_SECRET) {
      // coturn REST: issue a temporary grant, never send the relay's shared secret to a client.
      const username = `${Math.floor(Date.now() / 1000) + 3600}:${a.id}`;
      const credential = createHmac('sha1', process.env.TURN_SECRET).update(username).digest('base64');
      iceServers.push({ urls, username, credential });
    }
    return Response.json({ iceServers }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    return fail(e);
  }
}
