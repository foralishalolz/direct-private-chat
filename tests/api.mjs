import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { request } from 'playwright';
import 'dotenv/config';

const baseURL = process.env.TEST_URL || 'http://localhost:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname))
  throw Error('Only use a local disposable database.');
const ctx = () => request.newContext({ baseURL });
const adminURL = process.env.TEST_ADMIN_URL || baseURL;
if (!['localhost', '127.0.0.1'].includes(new URL(adminURL).hostname)) throw Error('The test console must run locally.');
const [a, b, other, staff] = await Promise.all([ctx(), ctx(), ctx(), request.newContext({ baseURL: adminURL })]);
const password = randomUUID(),
  created = [];
async function post(c, path, data, status = 200, headers = {}) {
  const r = await c.post('/api/' + path, { data, headers });
  assert.equal(
    r.status(),
    status,
    path + ' ' + (data.op || 'upload') + ' ' + (r.ok() ? '' : (await r.text()).slice(0, 100)),
  );
  return r.json();
}
async function create(c) {
  await post(c, 'session', { op: 'start' });
  const profile = { name: 'QA', username: 'qa_' + randomUUID().slice(0, 8), pic: '', bio: '' };
  const { user } = await post(c, 'session', { op: 'register', profile, password });
  created.push(c);
  return user;
}
try {
  assert.equal((await other.get('/api/sync')).status(), 401);
  assert.equal((await staff.get('/api/ops')).status(), 401);
  await post(other, 'session', { op: 'start' }, 403, { origin: 'https://invalid.example' });
  const one = await create(a),
    two = await create(b);
  await create(other);
  assert.equal((await other.get('/api/history')).status(), 200);
  assert.deepEqual(await (await other.get('/api/history')).json(), []);
  const room = (action) => post(a, 'sync', { op: 'room', peer: two.id, action });
  const msg = (text, extra = {}) => ({ id: randomUUID(), at: Date.now(), by: one.id, text, ...extra });
  const letter = msg('hello');
  await room({ op: 'send', message: letter });
  const sync = async (c) => (await (await c.get('/api/sync')).json()).live;
  assert.equal((await sync(b)).rooms[one.id].letters[0].text, 'hello');
  assert.deepEqual((await sync(other)).rooms, {});
  const delta = async (version = '') =>
    (await (await b.get('/api/sync', { headers: { 'X-Room-Versions': version } })).json()).live;
  const version = (await delta()).versions[one.id];
  assert(version);
  const cached = await delta(version);
  assert(!cached.rooms[one.id]);
  assert.equal(cached.versions[one.id], version);
  await room({ op: 'edit', id: letter.id, text: 'edited' });
  assert.equal((await delta(version)).rooms[one.id].letters[0].text, 'edited');
  assert.equal((await sync(b)).rooms[one.id].letters[0].text, 'edited');
  const pic = await readFile('public/app-192.png'),
    png = { 'Content-Type': 'image/png' };
  const { url } = await post(a, 'media?once&peer=' + two.id, pic, 200, png);
  await room({ op: 'send', message: msg('Photo', { kind: 'once', url }) });
  assert.equal((await other.get(url)).status(), 404);
  assert.equal((await b.get(url, { headers: { 'X-Bitchat-Media': 'regular' } })).status(), 404);
  await post(
    a,
    'sync',
    { op: 'room', peer: two.id, action: { op: 'send', message: msg('Photo', { kind: 'photo', url }) } },
    403,
  );
  await post(
    a,
    'sync',
    {
      op: 'room',
      peer: two.id,
      action: { op: 'send', message: msg('When?', { kind: 'poll', options: ['Now', 'Later'] }) },
    },
    400,
  );
  await post(a, 'sync', { op: 'room', peer: two.id, action: { op: 'vote', id: letter.id, choice: 1 } }, 400);
  assert.equal((await a.get(url)).status(), 403);
  assert.deepEqual(await (await b.get(url)).body(), pic);
  assert.equal((await b.get(url)).status(), 410);
  const audio = Buffer.alloc(11520, 42),
    audioType = { 'Content-Type': 'audio/mpeg' };
  const part = 'media?peer=' + two.id + '&total=' + audio.length;
  const { id } = await post(a, part + '&offset=0', audio.subarray(0, 4096), 200, audioType);
  const next = part + '&offset=4096&upload=' + id;
  await post(b, 'media?total=' + audio.length + '&offset=4096&upload=' + id, audio.subarray(4096), 409, audioType);
  await post(a, next, audio.subarray(4096), 200, audioType);
  const src = '/api/media/' + id;
  await room({ op: 'send', message: msg('Note', { kind: 'audio', url: src, duration: 11 }) });
  assert.deepEqual(await (await b.get(src)).body(), audio);
  const range = await b.get(src, { headers: { Range: 'bytes=4080-4130' } });
  assert.equal(range.status(), 206);
  assert.deepEqual(await range.body(), audio.subarray(4080, 4131));
  const photo = await post(a, 'media?share', pic, 200, png);
  await post(b, 'sync', {
    op: 'room',
    peer: one.id,
    action: { op: 'send', message: { ...msg('reply'), by: two.id } },
  });
  await post(a, 'social', { op: 'invite', peer: two.id });
  await post(b, 'social', { op: 'accept', peer: one.id });
  const moment = { id: randomUUID(), pic: photo.url, text: 'Test', story: false, place: '' };
  await post(b, 'sync', { op: 'publish', post: moment }, 400);
  await post(a, 'sync', { op: 'publish', post: moment });
  await post(b, 'sync', { op: 'moment', id: moment.id, change: 'like' });
  await post(b, 'sync', { op: 'moment', id: moment.id, change: 'comment', text: 'yes' });
  assert.equal((await sync(a)).moments[0].comments.length, 1);
  await post(b, 'sync', { op: 'moment', id: moment.id, change: 'delete' }, 403);
  await post(a, 'sync', { op: 'moment', id: moment.id, change: 'delete' });
  assert.equal((await b.get(photo.url)).status(), 404);
  assert.ok((await post(a, 'rtc', { peer: two.id })).iceServers.length);
  const call = randomUUID();
  for (const [c, to, type] of [
    [a, two.id, 'ring'],
    [b, one.id, 'accept'],
    [a, two.id, 'end'],
  ])
    await post(c, 'sync', { op: 'signal', signal: { to, call, type, data: '' } });
  assert.ok((await sync(b)).signals.some((s) => s.call === call && s.type === 'end'));
  await post(b, 'safety', {
    op: 'report',
    subject: one.id,
    kind: 'Message',
    item: letter.id,
    category: 'Other',
    note: 'QA',
  });
  await post(b, 'safety', { op: 'block', subject: one.id, on: true });
  assert.deepEqual((await sync(a)).rooms, {});
  await post(a, 'rtc', { peer: two.id }, 404);
  await post(b, 'safety', { op: 'block', subject: one.id, on: false });
  if (process.env.ADMIN_PASSWORD && adminURL !== baseURL) {
    const get = (c, path) => c.get(path, { maxRedirects: 0 });
    const root = await get(staff, '/');
    assert.equal(root.status(), 307);
    assert.equal(new URL(root.headers().location).origin, new URL(baseURL).origin);
    const consolePage = await get(staff, '/admin');
    assert.equal(consolePage.status(), 200);
    const offHost = await get(other, '/admin');
    assert.equal(offHost.status(), 307);
    assert.equal(offHost.headers().location, new URL('/admin', adminURL).href);
    await post(other, 'ops', { op: 'login' }, 404);
  }
  if (process.env.ADMIN_PASSWORD) {
    await post(staff, 'ops', { op: 'login', password: process.env.ADMIN_PASSWORD });
    assert.equal((await staff.get('/api/ops')).status(), 200);
    await post(staff, 'ops', { op: 'suspend', id: one.id, hours: 1, reason: 'Testing account guard' });
    assert.ok((await (await a.get('/api/sync')).json()).lock);
    await post(staff, 'ops', { op: 'restore', id: one.id });
    assert.ok(await sync(a));
    await post(staff, 'ops', { op: 'logout' });
    console.log('Admin moderation and restoration passed');
  }
  console.log(
    'Session isolation, messages, media, playback ranges, Moments, call signaling, reporting and block checks passed',
  );
} finally {
  try {
    for (const c of created) await post(c, 'session', { op: 'deleteAccount', confirmation: 'DELETE', password });
  } finally {
    await Promise.all([a, b, other, staff].map((c) => c.dispose()));
  }
}
