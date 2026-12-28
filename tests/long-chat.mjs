import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { request } from 'playwright';
import { Pool } from 'pg';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Requires disposable local DB');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const users = [];
async function post(c, route, data) {
  const r = await c.post('/api/' + route, { data });
  assert.equal(r.status(), 200, route + ' ' + data.op + ' ' + r.status());
  return r.json();
}
async function account(name) {
  const c = await request.newContext({ baseURL: 'http://localhost:3000' });
  const { user } = await post(c, 'session', {
    op: 'register',
    password: randomUUID(),
    profile: { name, username: 'qa_' + randomUUID().slice(0, 8), pic: '', bio: '' },
  });
  const result = { c, id: user.id };
  users.push(result);
  return result;
}
try {
  const a = await account('River'),
    b = await account('June');
  const pair = [a.id, b.id].sort();
  const batch = (u, v, items) => post(u.c, 'sync', { op: 'texts', peer: v.id, items });
  const msg = (u, text) => ({ id: randomUUID(), by: u.id, at: Date.now(), text });
  const read = async (version = '') => {
    const r = await a.c.get('/api/sync', { headers: { 'X-Room-Versions': version } });
    assert.equal(r.status(), 200);
    return (await r.json()).live;
  };
  const first = msg(a, 'First');
  await batch(a, b, [first]);
  await pool.query(
    `update bkcho.conversations set room=jsonb_set(room,'{letters}',
    (select jsonb_agg(jsonb_build_object('id',gen_random_uuid(),'by', $3::uuid,'at', $4::bigint+n,
      'text',repeat('q',105),'ephemeral',false) order by n) from generate_series(1,3999) n)
    || (room->'letters')) where a=$1 and b=$2`,
    [...pair, a.id, Date.now() - 100000],
  );
  const before = await read();
  const version = before.versions[b.id];
  assert(version);
  assert.equal(before.rooms[b.id].letters.length, 4000);
  assert.equal((await read(version)).rooms[b.id], undefined);
  const items = Array.from({ length: 120 }, (_, i) => msg(a, 'burst ' + i));
  const replies = Array.from({ length: 30 }, (_, i) => msg(b, 'reply ' + i));
  const start = Date.now();
  const send = async (u, v, list, size) => {
    for (let i = 0; i < list.length; i += size) {
      const slice = list.slice(i, i + size);
      const result = await batch(u, v, slice);
      assert.deepEqual((await batch(u, v, slice)).times, result.times);
    }
  };
  await Promise.all([send(a, b, items, 40), send(b, a, replies, 10)]);
  const fresh = await read(version);
  const room = fresh.rooms[b.id];
  assert.equal(room.letters.length, 4150);
  assert.deepEqual(room.letters.slice(0, 4000), before.rooms[b.id].letters);
  for (const [u, list] of [
    [a, items],
    [b, replies],
  ])
    assert.deepEqual(
      room.letters
        .slice(4000)
        .filter((m) => m.by === u.id)
        .map((m) => m.id),
      list.map((m) => m.id),
    );
  assert(room.letters.slice(4000).every((m, i) => m.at > room.letters[3999 + i].at));
  const last = items.at(-1);
  await post(b.c, 'sync', { op: 'receipt', peer: a.id, id: last.id, read: true });
  const seen = await read(fresh.versions[b.id]);
  assert.equal(seen.rooms[b.id].reads[b.id], room.letters.find((m) => m.id === last.id).at);
  await pool.query("update bkcho.accounts set desk=jsonb_set(desk,'{receipts}','false') where id=$1", [b.id]);
  assert.equal((await read(seen.versions[b.id])).rooms[b.id].reads[b.id], undefined);
  console.log(
    '4,000 prior messages preserved, 150 concurrent messages with duplicate retries, ordering, receipt privacy and version invalidation passed in ' +
      (Date.now() - start) +
      ' ms.',
  );
} finally {
  for (const u of users) {
    await u.c.dispose();
    await pool.query('delete from bkcho.accounts where id=$1', [u.id]);
  }
  await pool.end();
}
