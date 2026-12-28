// Run with node --import tsx, against a disposable local database and local app.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { request } from 'playwright';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Local tests only');
const { pool } = await import('../src/db/index.ts').then((mod) => mod.default || mod);
const { sendChallenge, verifyAddress } = await import('../src/server/recovery.ts').then((mod) => mod.default || mod);
const client = await request.newContext({ baseURL: 'http://localhost:3000' });
const username = 'qa_' + randomUUID().slice(0, 8);
const email = username + '@example.invalid';
const password = randomUUID();
const fetch = globalThis.fetch;
let id;
let code = '';
try {
  const created = await client.post('/api/enter', {
    data: { op: 'register', email, password, profile: { username, name: 'Local test', pic: '', bio: '' } },
  });
  assert(created.ok());
  id = (await (await client.post('/api/session', { data: { op: 'check' } })).json()).owner;
  assert(id);
  process.env.RECOVERY_FROM = 'mock@example.invalid';
  process.env.RESEND_API_KEY = 'test';
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    const body = JSON.parse(options.body);
    assert.equal(body.to[0], email);
    code = body.text.split('\n')[2];
    return new Response('{}');
  };
  assert.equal(await sendChallenge('reset', username), false);
  assert.equal(await sendChallenge('verify', username), true);
  const reset = (value) =>
    client.post('/api/recovery', { data: { op: 'reset', identifier: username, code: value, password: randomUUID() } });
  assert.equal((await reset(code)).status(), 400);
  await verifyAddress({ id }, code);
  await assert.rejects(() => verifyAddress({ id }, code));
  assert.equal(await sendChallenge('reset', username), false);
  const rewind = () =>
    pool.query("update bkcho.account_recovery set sent_at=now()-interval '2 minutes' where account=$1", [id]);
  await rewind();
  assert.equal(await sendChallenge('reset', username), true);
  await pool.query("update bkcho.account_recovery set challenge_until=now()-interval '1 minute' where account=$1", [
    id,
  ]);
  assert.equal((await reset(code)).status(), 400);
  await rewind();
  assert.equal(await sendChallenge('reset', username), true);
  assert.equal((await reset(code)).status(), 200);
  assert.equal((await reset(code)).status(), 400);
  console.log('Mock sender, verification, resend interval, expiry and single-use email reset passed.');
} finally {
  globalThis.fetch = fetch;
  if (id) await pool.query('delete from bkcho.accounts where id=$1', [id]);
  await pool.end();
  await client.dispose();
}
