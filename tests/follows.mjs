import { request, chromium } from 'playwright';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only for local disposable data');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const baseURL = 'http://localhost:3000';
const users = [],
  pass = randomUUID();
const post = async (c, path, data, status = 200, headers = {}) => {
  const r = await c.post('/api/' + path, { data, headers });
  assert.equal(
    r.status(),
    status,
    path + ' ' + (data.op || '') + ' ' + r.status() + ' ' + (r.ok() ? '' : (await r.text()).slice(0, 160)),
  );
  return r.json();
};
async function create(name) {
  const c = await request.newContext({ baseURL });
  const profile = { name, username: 'qa_' + randomUUID().slice(0, 8), bio: '', pic: '' };
  const boot = await post(c, 'session', { op: 'register', profile, password: pass });
  users.push({ c, id: boot.user.id, boot });
  return users.at(-1);
}
const get = async (c, path = 'sync') => {
  const r = await c.get('/api/' + path);
  assert(r.ok(), path + ' ' + r.status());
  return r.json();
};
const message = (u, v, text, code = 200) =>
  post(
    u.c,
    'sync',
    {
      op: 'room',
      peer: v.id,
      action: { op: 'send', message: { id: randomUUID(), by: u.id, at: Date.now(), text } },
    },
    code,
  );

const social = (u, v, op, status = 200) => post(u.c, 'social', { op, peer: v.id }, status);
const edges = async (u) => (await get(u.c)).live.follows;
const errors = [];
let browser, sender, receiver;
async function page(u, width) {
  const p = await browser.newPage({
    baseURL,
    viewport: { width, height: 810 },
    storageState: await u.c.storageState(),
  });
  p.setDefaultTimeout(7500);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('/');
  await p.locator('.stage.dark .inbox').waitFor();
  return p;
}
async function shot(p, name) {
  if (!process.env.SCREENSHOTS) return;
  await p.waitForTimeout(390);
  await p.screenshot({ path: '../violet' + name + '.png' });
}
const button = (p, name) => p.getByRole('button', { name, exact: true }).last();
try {
  const a = await create('Maya Harper'),
    b = await create('Sam Park'),
    c = await create('Priya Roy');
  // A pre-upgrade account can have no visible chats and a stored default of light.
  await pool.query(
    "update bkcho.accounts set desk=desk - 'welcomeUntil' - 'palette' || '{\"dark\":false}'::jsonb where id=$1",
    [a.id],
  );
  await pool.query('update bkcho.accounts set desk=desk || \'{"privateAccount":true}\'::jsonb where id=$1', [b.id]);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  sender = await page(a, 390);
  receiver = await page(b, 320);
  assert.equal(await sender.locator('.find-cta,.welcome-inbox').count(), 0);
  await button(receiver, 'Find People').waitFor();
  await shot(receiver, 'New');
  await sender.locator('.inbox input').fill('@' + b.boot.user.username);
  const row = sender.locator('.directory-results .person-row').filter({ hasText: b.boot.user.name });
  await button(row, 'Follow').waitFor();
  await shot(sender, 'Search');
  await button(row, 'Follow').click();
  await button(row, 'Requested').waitFor();
  await button(row, 'Requested').click();
  await button(row, 'Follow').waitFor();
  assert.equal((await edges(a)).length, 0);
  await button(row, 'Follow').click();
  await button(row, 'Requested').waitFor();
  await social(a, b, 'follow');
  await social(a, b, 'acceptFollow', 409);
  await social(a, a, 'follow', 400);
  assert.equal((await edges(b)).length, 1);
  assert.equal((await edges(c)).length, 0);
  await receiver.locator('.top-notifications i').waitFor();
  await button(receiver, 'Notifications').click();
  await receiver.getByText('Follow requests', { exact: true }).click();
  await button(receiver, 'Decline').waitFor();
  await shot(receiver, 'Request');
  await button(receiver, 'Decline').click();
  await button(row, 'Follow').waitFor();
  await button(row, 'Follow').click();
  await button(receiver, 'Accept').click();
  await button(row, 'Following').waitFor();
  await button(receiver, 'Follows').click();
  await button(receiver, 'Remove').waitFor();
  await shot(receiver, 'Followers');
  const link = (await edges(a))[0];
  assert(link.accepted && link.outgoing);
  assert.equal(link.person.id, b.id);
  assert.equal((await edges(b))[0].outgoing, false);
  assert.equal((await get(a.c, 'social')).length, 0);
  assert.equal(Object.keys((await get(a.c)).live.rooms).length, 0);
  await message(a, b, 'no access', 403);
  await receiver.reload();
  await receiver.locator('.inbox').waitFor();
  assert.equal(await receiver.locator('.find-cta,.welcome-inbox').count(), 0);
  await sender.reload();
  await sender.locator('.inbox input').fill(b.boot.user.name);
  await button(row, 'Following').click();
  await button(sender, 'Unfollow').click();
  await button(row, 'Follow').waitFor();
  assert.equal((await edges(a)).length, 0);
  await social(a, b, 'follow');
  await social(b, a, 'acceptFollow');
  await social(b, a, 'follow');
  await social(a, b, 'acceptFollow');
  await social(b, a, 'removeFollower');
  assert.equal((await edges(b)).length, 1);
  assert.equal((await edges(b))[0].outgoing, true);
  await social(a, b, 'follow');
  await post(b.c, 'safety', { op: 'block', subject: a.id, on: true });
  await social(a, b, 'follow', 403);
  await social(b, a, 'follow', 403);
  assert.equal((await get(a.c, 'sync?q=' + b.boot.user.username)).people.length, 0);
  await post(b.c, 'safety', { op: 'block', subject: a.id, on: false });
  assert.equal((await edges(a)).length, 0);
  await social(a, c, 'follow');
  await social(c, a, 'acceptFollow');
  const photo = await post(c.c, 'media?share', await readFile('public/app-192.png'), 200, {
    'Content-Type': 'image/png',
  });
  const story = { id: randomUUID(), pic: photo.url, text: 'Friends only', story: true, place: '', audience: 'friends' };
  await post(c.c, 'sync', { op: 'publish', post: story });
  assert(!(await get(a.c)).live.moments.some((m) => m.id === story.id));
  await post(c.c, 'sync', { op: 'publish', post: { ...story, id: randomUUID(), text: 'Weekend', audience: 'public' } });
  await sender.reload();
  await button(sender, 'Moments').click();
  await sender.getByAltText('Weekend', { exact: true }).first().waitFor();
  await message(c, a, 'See you tonight?');
  await sender.reload();
  await sender.locator('.convo-inner').first().click();
  await sender.locator('.composer textarea').fill('Of course 💜');
  await button(sender, 'Text effects').click();
  await button(sender, 'Normal').waitFor();
  await shot(sender, 'Effects');
  assert.equal((await sender.locator('.format-tray button').count()) > 7, true);
  assert.deepEqual(errors, []);
  console.log(
    'First session, returning empty inbox, name and handle search, live requests, cancellation, approval, decline, one-way follows, privacy, unfollow, removal, blocks, story access and effects passed.',
  );
} catch (e) {
  if (sender) await shot(sender, 'SenderFail');
  if (receiver) await shot(receiver, 'ReceiverFail');
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await c.dispose();
  }
  await pool.end();
}
