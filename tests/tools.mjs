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
let browser;
try {
  const a = await create('Nova'),
    b = await create('Ari'),
    c = await create('Sam');
  await post(a.c, 'social', { op: 'presence', activity: 'Playing' });
  await message(a, b, 'Hey there');
  await message(b, a, 'Hello');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  assert.equal((await get(b.c)).live.people.find((i) => i.id === a.id)?.activity, 'Playing');
  await post(c.c, 'session', { op: 'save', owner: c.id, desk: { ...c.boot.desk, privateAccount: true } });
  await message(a, c, 'Private message', 403);
  await post(a.c, 'social', { op: 'invite', peer: c.id });
  assert((await get(c.c, 'social')).some((f) => f.id === a.id && !f.accepted));
  await post(c.c, 'social', { op: 'accept', peer: a.id });
  assert.deepEqual((await get(b.c, 'sync?q=')).people, []);
  const photo = await post(b.c, 'media?share', await readFile('public/app-192.png'), 200, {
    'Content-Type': 'image/png',
  });
  const m = {
    id: randomUUID(),
    pic: photo.url,
    text: 'test',
    story: true,
    place: '',
    audience: 'friends',
  };
  await post(b.c, 'sync', { op: 'publish', post: m });
  assert(!(await get(c.c)).live.moments.some((p) => p.id === m.id));
  await post(b.c, 'sync', { op: 'publish', post: { ...m, id: randomUUID(), audience: 'mutual' } });
  assert((await get(c.c)).live.moments.some((p) => p.text === 'test'));
  console.log('Presence, private accounts, friends, empty search privacy and Moments passed');
  const n = await post(a.c, 'plans', { kind: 'live', body: '☐ travel', peer: b.id });
  await post(b.c, 'plans', { ...n, kind: 'live', peer: a.id, body: '☑ travel' });
  await post(a.c, 'plans', { ...n, kind: 'live', peer: b.id, body: 'stale' }, 409);
  assert(!(await get(c.c, 'plans')).length);
  const img = await post(a.c, 'media?peer=' + b.id, await readFile('public/app-192.png'), 200, {
    'Content-Type': 'image/png',
  });
  const image = img.url.split('/').at(-1);
  const send = await post(a.c, 'plans', {
    kind: 'capsule',
    body: 'surprise',
    due: Date.now() + 60000,
    peer: b.id,
    image,
  });
  assert(!(await get(b.c, 'plans')).some((i) => i.id === send.id));
  assert(!(await b.c.get(img.url)).ok());
  assert.equal((await c.c.post('/api/tick')).status(), 403);
  const token = (await pool.query('select token from bkcho.job_key')).rows[0].token;
  const tick = () => post(a.c, 'tick', {}, 200, { 'x-job-key': token });
  await pool.query('update bkcho.plans set due=1 where id=$1', [send.id]);
  const sent = await Promise.all([tick(), tick()]);
  assert.equal(sent[0].sent + sent[1].sent, 1);
  assert((await b.c.get(img.url)).ok());
  assert((await get(b.c)).live.rooms[a.id].letters.some((m) => m.text.includes('surprise')));
  await pool.query('update bkcho.media set created=1 where id=$1', [image]);
  await pool.query('select bkcho.prune_images()');
  assert.equal((await b.c.get(img.url)).status(), 404);
  console.log(
    'Collaborative notes, edit conflicts, sealed delivery, concurrent dispatch, private media and expiration passed',
  );
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const pages = await Promise.all(
    [a, b].map(async (u) => {
      const p = await browser.newPage({
        baseURL,
        viewport: { width: 390, height: 844 },
        storageState: await u.c.storageState(),
      });
      p.setDefaultTimeout(9500);
      p.on('pageerror', (e) => console.error('Browser', e.message));
      await p.goto('/');
      if (process.env.SCREENSHOTS) await p.screenshot({ path: '../newhome' + u.boot.user.name + '.png' });
      await p.locator('.convo-inner').first().click();
      await p.getByText('Hey there', { exact: true }).waitFor();
      return p;
    }),
  );
  const first = pages[0],
    click = (p, name) => p.getByRole('button', { name, exact: true }).last().click();
  await first.waitForTimeout(500);
  if (process.env.SCREENSHOTS) await first.screenshot({ path: '../newchat.png' });
  await first.getByText('Hello', { exact: true }).dblclick();
  await first.locator('.composer textarea').fill('Keep this draft');
  await click(first, 'Cancel reply');
  await first.locator('.reply-preview').waitFor({ state: 'detached' });
  assert.equal(await first.locator('.composer textarea').inputValue(), 'Keep this draft');
  await first.locator('.composer textarea').fill('');
  await click(first, 'Emoji');
  await first.getByLabel('Search emoji').fill('heart');
  await first.locator('.emoji-keys button').first().click();
  await click(first, 'Close emoji');
  await first.locator('.composer textarea').fill('');
  await click(first, 'Add');
  await click(first, 'Chat options');
  await click(first, 'Select messages');
  await first.getByText('Hello', { exact: true }).click();
  await click(first, 'Save');
  await click(first, 'Add');
  await click(first, 'Chat options');
  await click(first, 'Saved messages');
  await first.getByRole('dialog').getByText('Hello').waitFor();
  await first.locator('.sheet-x').last().click();
  await first.waitForTimeout(450);
  await Promise.all(
    pages.map(async (p) => {
      await click(p, 'Add');
      await click(p, 'Chat options');
      await click(p, 'Private chat');
      await p.getByPlaceholder(/Shared passphrase/).fill(pass);
      await click(p, 'Unlock');
      await p.getByText('Connected · Encrypted').waitFor({ timeout: 18000 });
    }),
  );
  await first.getByPlaceholder('Private message').fill('Secret test');
  await click(first, 'Send privately');
  await pages[1].getByText('Secret test').waitFor();
  assert(!JSON.stringify(await get(b.c)).includes('Secret test'));
  for (const p of pages) await click(p, 'Lock and clear');
  console.log(
    'Double tap reply, emoji search, selection, saved messages, live encrypted messaging and no durable transcript passed',
  );
  await first.waitForTimeout(450);
  await click(first, 'Add');
  await click(first, 'Photos');
  await first.locator('input[type=file]').first().setInputFiles('public/app-192.png');
  await click(first, 'Square');
  await click(first, 'Pop');
  await click(first, 'Rotate');
  await click(first, 'Text');
  await first.getByLabel('Photo text').fill('Photo check');
  await click(first, 'Use photo');
  await click(first, 'Send');
  assert.equal(await first.locator('.delivery-sheet').count(), 0);
  const fresh = pages[1].locator('.picture-cache img').last();
  await fresh.waitFor({ timeout: 16000 });
  const live = (await get(b.c)).live.rooms[a.id].letters.findLast((m) => m.kind === 'photo');
  assert.equal(live.kind, 'photo');
  await pool.query('update bkcho.media set created=1 where id=$1', [live.url.split('/').at(-1)]);
  await pool.query('select bkcho.prune_images()');
  assert.equal((await b.c.get(live.url)).status(), 404);
  await pages[1].reload();
  await pages[1].locator('.convo-inner').first().click();
  await fresh.waitFor();
  await fresh.click();
  await pages[1].locator('.lightbox img[src^="blob:"]').waitFor();
  await click(pages[1], 'Remove copy');
  console.log(
    'Photo filtering, crop, rotation, caption, local persistence after cloud expiry and cache deletion passed',
  );
  const later = await post(a.c, 'plans', {
    kind: 'later',
    peer: b.id,
    body: 'cancel me',
    due: Date.now() + 60000,
  });
  await post(b.c, 'safety', { op: 'block', subject: a.id, on: true });
  assert(!(await get(a.c, 'plans')).some((i) => [n.id, later.id].includes(i.id)));
  console.log('Blocking cancels pending deliveries and shared notes');
} finally {
  if (browser) await browser.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await c.dispose();
  }
  await pool.end();
}
