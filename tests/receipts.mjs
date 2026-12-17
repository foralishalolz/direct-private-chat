import { request } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const baseURL = 'http://localhost:3000';
const password = randomUUID();
const make = async () => {
  const c = await request.newContext({ baseURL });
  const { user } = await (
    await c.post('/api/session', {
      data: {
        op: 'register',
        password,
        profile: { name: 'Tester', username: 'qa_' + randomUUID().slice(0, 8), bio: '', pic: '' },
      },
    })
  ).json();
  return { c, id: user.id };
};
const [a, b] = await Promise.all([make(), make()]);
const post = async (u, data) => {
  const r = await u.c.post('/api/sync', { data });
  assert.ok(r.ok(), await r.text());
  return r.json();
};
const read = async () => (await (await a.c.get('/api/sync')).json()).live.rooms[b.id];
const send = async () => {
  const id = randomUUID();
  const { at } = await post(a, {
    op: 'room',
    peer: b.id,
    action: { op: 'send', message: { id, at: 42, by: a.id, text: 'Test' } },
  });
  return { id, at };
};
const first = await send(),
  second = await send();
assert.ok(first.at > 42 && second.at > first.at);
const ack = (msg, seen) => post(b, { op: 'receipt', peer: a.id, id: msg.id, read: seen });
await ack(second, false);
assert.equal((await read()).delivered[b.id], second.at);
assert.ok(!(await read()).reads[b.id]);
await ack(first, true);
assert.equal((await read()).reads[b.id], first.at);
assert.equal((await read()).delivered[b.id], second.at);
await ack(second, true);
await ack(first, true);
assert.equal((await read()).reads[b.id], second.at);
console.log('Receipts confirmed. Delivery, ordering and read boundaries passed.');
for (const { c } of [a, b]) {
  await c.post('/api/session', { data: { op: 'deleteAccount', confirmation: 'DELETE', password } });
  await c.dispose();
}
