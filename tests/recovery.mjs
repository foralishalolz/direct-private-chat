import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { request } from 'playwright';
import { Pool } from 'pg';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Requires a disposable local database.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const baseURL = 'http://localhost:3000';
const client = await request.newContext({ baseURL });
const other = await request.newContext({ baseURL });
const raw = (data, path = 'recovery', c = client) => c.post('/api/' + path, { data });
const post = async (data, path = 'recovery', status = 200, c = client) => {
  const r = await raw(data, path, c);
  assert.equal(r.status(), status, path + ' ' + data.op);
  return r.json();
};
const username = 'qa_' + randomUUID().slice(0, 8);
const email = username + '@example.invalid';
const original = randomUUID(),
  password = randomUUID(),
  last = randomUUID();
const profile = { name: 'Recovery QA', username, pic: '', bio: '' };
let id;
try {
  assert.equal((await post({ username, op: 'check' }, 'availability')).available, true);
  await post({ op: 'register', profile, password: original, email: 'not-an-address' }, 'enter', 400);
  const first = await post({ op: 'register', profile, password: original, email }, 'enter');
  assert.match(first.code, /^(?:[A-F\d]{4}-){7}[A-F\d]{4}$/);
  id = (await post({ op: 'check' }, 'session')).owner;
  assert(id);
  assert.equal((await post({ username, op: 'check' }, 'availability')).available, false);
  const exposed = JSON.stringify(await post({ op: 'login', username, password: original }, 'session', 200, other));
  assert(!exposed.includes(email) && !exposed.includes(first.code));
  const state = await post({ op: 'options' });
  assert.equal(state.verified, false);
  assert.equal(state.email, email);
  assert.equal(state.mail, false);
  const row = (await pool.query('select backup_hash from bkcho.account_recovery where account=$1', [id])).rows[0];
  assert.equal(row.backup_hash.length, 64);
  await post({ op: 'send', username }, 'recovery', 503);
  await post({ op: 'configure', current: 'wrong', email }, 'recovery', 401);
  const reset = { op: 'reset', identifier: email.toUpperCase(), code: first.code, password };
  await post({ ...reset, identifier: 'wrong_identifier' }, 'recovery', 400);
  await post({ ...reset, password: 'short' }, 'recovery', 400);
  const responses = await Promise.all([raw(reset), raw(reset)]);
  assert.deepEqual(responses.map((r) => r.status()).sort(), [200, 400]);
  const next = await responses.find((r) => r.ok()).json();
  assert(next.code && first.code !== next.code);
  for (const c of [client, other]) assert.equal((await post({ op: 'check' }, 'session', 200, c)).owner, null);
  await post({ op: 'login', username, password: original }, 'session', 401);
  await post({ op: 'login', username, password }, 'session');
  const replacement = await post({ op: 'configure', current: password, email: '' });
  assert(replacement.code && replacement.saved && !replacement.email);
  await post({ ...reset, code: next.code, identifier: username }, 'recovery', 400);
  await post({ ...reset, code: replacement.code }, 'recovery', 400);
  await post({ ...reset, identifier: '@' + username, code: replacement.code, password: last });
  assert.equal((await post({ op: 'login', username, password: last }, 'session')).user.id, id);
  await post({ op: 'deleteAccount', confirmation: 'DELETE', password: last }, 'session');
  assert.equal((await pool.query('select 1 from bkcho.account_recovery where account=$1', [id])).rowCount, 0);
  console.log('Private recovery, optional email, replay prevention, session revocation, rotation and deletion passed.');
} finally {
  await client.dispose();
  await other.dispose();
  if (id) await pool.query('delete from bkcho.accounts where id=$1', [id]);
  await pool.end();
}
