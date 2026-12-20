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
const errors = [];
let browser, p, r;
const btn = (page, name) => page.getByRole('button', { name, exact: true }).last();
const click = (page, name) => btn(page, name).click();
const dialog = (page) => page.getByRole('dialog').last();
const shot = async (page, name) => {
  if (!process.env.SCREENSHOTS || !page) return;
  await page.waitForTimeout(440);
  await page.screenshot({ path: '../lilac' + name + '.png' });
};
const openChat = async (page) => {
  await page.locator('.convo-inner').first().click();
  await page.locator('.composer textarea').waitFor();
  await page.waitForTimeout(360);
};
const hold = (page, name = 'Send') => btn(page, name).click({ delay: 600 });
async function page(u, width) {
  const page = await browser.newPage({
    baseURL,
    viewport: { width, height: 836 },
    permissions: ['microphone'],
    hasTouch: true,
    storageState: await u.c.storageState(),
  });
  page.setDefaultTimeout(7000);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('page error', e.message);
  });
  await page.goto('/');
  return page;
}
const command = (a, b, action) => post(a.c, 'sync', { op: 'room', peer: b.id, action });
try {
  const a = await create('Maya Harper'),
    b = await create('Jordan Lane'),
    c = await create('Mira Kim');
  await message(a, b, 'Here for you');
  await message(b, a, 'Thanks!');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  const png = await readFile('public/app-192.png');
  const { url } = await post(a.c, 'media?share', png, 200, { 'Content-Type': 'image/png' });
  await post(a.c, 'session', { op: 'edit', profile: { ...a.boot.user, pic: url } });
  const policy = (mode, ids = []) => post(a.c, 'session', { op: 'photoPolicy', value: { mode, ids } });
  const check = async (u, yes) => {
    const result = (await get(u.c, 'sync?q=' + a.boot.user.username)).people[0];
    assert.equal(result.pic, yes ? url : '');
    assert.equal(result.photoPolicy, undefined);
    assert.equal((await u.c.get(url)).status(), yes ? 200 : 404);
    if (u.id === b.id) {
      const snapshot = await get(b.c);
      assert.equal(snapshot.live.people.find((x) => x.id === a.id).pic, yes ? url : '');
      assert.equal((await get(b.c, 'social')).find((x) => x.id === a.id).pic, yes ? url : '');
      if (!yes) assert(!JSON.stringify(snapshot).includes(url));
    }
  };
  await check(c, true);
  await policy('contacts');
  await check(b, true);
  await check(c, false);
  await policy('except', [b.id]);
  await check(b, false);
  await policy('partner');
  await check(b, false);
  await command(a, b, {
    op: 'send',
    message: { id: randomUUID(), by: a.id, at: Date.now(), kind: 'request', text: 'Match?' },
  });
  await command(b, a, { op: 'couple', on: true });
  await check(b, true);
  await check(c, false);
  await command(b, a, { op: 'couple', on: false });
  await check(b, false);
  await policy('chosen', [c.id]);
  await check(c, true);
  await check(b, false);
  assert.equal((await get(b.c)).live.friendships[0].person.pic, '');
  await policy('none');
  await check(c, false);
  await check(b, false);
  await post(a.c, 'session', {
    op: 'save',
    owner: a.id,
    desk: { ...a.boot.desk, photoPolicy: { mode: 'everyone', ids: [] } },
  });
  await check(b, false);
  await post(a.c, 'session', { op: 'closeFriends', value: [b.id] });
  await message(a, c, 'Hi');
  await message(c, a, 'Hello');
  const photo = await post(a.c, 'media?share', png, 200, { 'Content-Type': 'image/png' });
  const moment = {
    id: randomUUID(),
    pic: photo.url,
    text: 'Private circle',
    story: true,
    place: '',
    audience: 'close',
  };
  await post(a.c, 'sync', { op: 'publish', post: moment });
  assert((await get(b.c)).live.moments.some((m) => m.id === moment.id));
  assert(!(await get(c.c)).live.moments.some((m) => m.id === moment.id));
  assert.equal((await c.c.get(photo.url)).status(), 404);
  await message(b, a, 'Meet me at the cafe');
  console.log(
    'Passed server photo filtering, direct URLs, active partner changes, stale saves, friend lists and Close Friends visibility.',
  );
  const asset = await post(a.c, 'media?peer=' + b.id, png, 200, { 'Content-Type': 'image/png' });
  const caption = await post(a.c, 'media?peer=' + b.id + '&once', Buffer.from('A secret caption'), 200, {
    'Content-Type': 'text/plain',
  });
  await command(a, b, {
    op: 'send',
    message: {
      id: randomUUID(),
      at: Date.now(),
      by: a.id,
      kind: 'once',
      onceType: 'photo',
      url: asset.url,
      captionUrl: caption.url,
      text: 'View once photo',
    },
  });
  assert.equal((await c.c.get(asset.url)).status(), 404);
  assert.deepEqual(await (await b.c.get(asset.url)).body(), png);
  assert.equal((await b.c.get(asset.url)).status(), 410);
  assert.equal(await (await b.c.get(caption.url)).text(), 'A secret caption');
  assert.equal((await b.c.get(caption.url)).status(), 410);
  await command(b, a, { op: 'open', id: (await get(b.c)).live.rooms[a.id].letters.at(-1).id });
  console.log('Passed one-time photo and caption access.');
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  p = await page(a, 390);
  await click(p, 'Profile');
  await click(p, 'View profile photo');
  await p.locator('.lightbox img[src^="blob:"]').waitFor();
  assert.equal(await p.locator('.lightbox a[download]').count(), 0);
  await p.locator('.lightbox [aria-label=Close]').click();
  await click(p, 'Edit Profile');
  await shot(p, 'Editor');
  await p.locator('.profile-fields button').nth(1).click();
  await p.locator('.detail-form input').fill('lilac_' + randomUUID().slice(0, 6));
  await shot(p, 'Username');
  await click(dialog(p), 'Save Username');
  await p.locator('.profile-fields').waitFor();
  await p.locator('.profile-fields button').nth(2).click();
  await p.locator('.detail-form input').fill('she/her');
  await click(dialog(p), 'Save Pronouns');
  await p.locator('.profile-fields').waitFor();
  await p.locator('.profile-extensions button').first().click();
  await p.locator('.detail-form input').fill('javascript:void(0)');
  await click(dialog(p), 'Save Links');
  await dialog(p).getByRole('alert').waitFor();
  await p.locator('.detail-form input').fill('https://example.org');
  await click(dialog(p), 'Save Links');
  await p.locator('.profile-fields').waitFor();
  await click(dialog(p), 'Back');
  await click(p, 'Settings');
  await shot(p, 'Settings');
  await click(dialog(p), 'Privacy');
  await dialog(p).getByText('Profile photo privacy', { exact: true }).click();
  await shot(p, 'Privacy');
  await dialog(p).getByText('Only share with…').click();
  await p.locator('.choices').last().getByText('Jordan Lane', { exact: false }).first().click();
  await click(dialog(p), 'Save audience');
  await dialog(p).getByText('Profile photo privacy', { exact: true }).waitFor();
  await click(dialog(p), 'Back');
  await p.getByPlaceholder('Search settings').waitFor();
  assert.equal((await b.c.get(url)).status(), 200);
  assert.equal((await c.c.get(url)).status(), 404);
  assert.equal((await get(b.c)).live.people.find((x) => x.id === a.id).details.pronouns, 'she/her');
  await dialog(p).getByText('Message defaults', { exact: true }).click();
  await click(dialog(p), 'Mono');
  await click(dialog(p), 'Bold');
  await shot(p, 'Defaults');
  await click(dialog(p), 'Gentle');
  await btn(dialog(p), 'Save defaults').first().click();
  await p.getByPlaceholder('Search settings').waitFor();
  await p.reload();
  await openChat(p);
  await shot(p, 'Header');
  assert.equal(
    await p.locator('.chat-header .header-leading input,.chat-header [aria-label="Chat options"]').count(),
    0,
  );
  const lookup = p.locator('.header-actions input[type=search]');
  await lookup.click();
  await lookup.fill('cafe');
  await p.locator('.search-hits button').first().waitFor();
  await shot(p, 'Search');
  await click(p, 'Close search');
  const draft = p.locator('.composer textarea');
  await draft.fill('Instant text');
  await btn(p, 'Send').tap();
  await p.locator('.thread').getByText('Instant text', { exact: true }).waitFor();
  assert.equal(await p.locator('.delivery-sheet').count(), 0);
  const letters = async () => (await get(b.c)).live.rooms[a.id].letters;
  await p.waitForTimeout(360);
  const last = (await letters()).at(-1);
  assert.deepEqual([last.text, last.font, last.style, last.fx], ['Instant text', 'Mono', 'Bold', 'Gentle']);
  await draft.fill('Secret line');
  await hold(p);
  await shot(p, 'Delivery');
  assert(!(await letters()).some((l) => l.text === 'Secret line'));
  await click(dialog(p), 'View once');
  await p.locator('.once-photo').filter({ hasText: 'Message' }).waitFor();
  await p.waitForTimeout(400);
  const single = (await letters()).at(-1);
  assert.equal(single.kind, 'once');
  assert.equal(single.onceType, 'text');
  assert(!JSON.stringify(await letters()).includes('Secret line'));
  assert.equal((await c.c.get(single.url)).status(), 404);
  assert.equal((await a.c.get(single.url)).status(), 403);
  r = await page(b, 320);
  await openChat(r);
  await r.locator('.once-photo').last().click();
  await dialog(r).getByText('Secret line', { exact: true }).waitFor();
  await shot(r, 'ViewOnce');
  await click(dialog(r), 'Close');
  await r.locator('.once-photo').last().filter({ hasText: 'Opened' }).waitFor();
  assert(!(await b.c.get(single.url)).ok());
  console.log(
    'Passed profile edits, link validation, settings, selected accounts, header search, immediate sending, lasting defaults and view-once text.',
  );
  await draft.fill('Styled');
  await hold(p);
  await click(dialog(p), 'Send with effect');
  await click(p, 'Screen');
  await click(p, 'Heartbeat');
  await p.waitForTimeout(460);
  await shot(p, 'Heartbeat');
  await click(p, 'Bubble');
  await click(p, 'Send with Slam');
  await p.waitForTimeout(440);
  assert.equal((await letters()).at(-1).fx, 'Slam');
  const record = async () => {
    await click(p, 'Voice note');
    await p.locator('.record-note .send-btn:enabled').waitFor();
    await p.waitForTimeout(500);
  };
  await record();
  await btn(p, 'Send voice note').tap();
  await p.locator('.audio-block').last().waitFor();
  assert.equal(await p.locator('.delivery-sheet').count(), 0);
  await record();
  await hold(p, 'Send voice note');
  await dialog(p).getByText('Listen once').waitFor();
  await shot(p, 'Voice');
  await click(dialog(p), 'Listen once');
  await p.waitForTimeout(550);
  const voice = (await letters()).at(-1);
  assert.equal(voice.onceType, 'voice');
  const access = await Promise.all([b.c.get(voice.url), b.c.get(voice.url)]);
  assert.deepEqual(access.map((v) => v.status()).sort(), [200, 410]);
  await record();
  await hold(p, 'Send voice note');
  await click(dialog(p), 'Send later');
  await click(dialog(p), 'In 1 hour');
  await click(dialog(p), 'Schedule message');
  await p.locator('.delivery-sheet').waitFor({ state: 'hidden' });
  const plan = (await get(a.c, 'plans')).find((x) => x.voice != null);
  assert(plan?.image);
  assert(!(await b.c.get('/api/media/' + plan.image)).ok());
  const token = (await pool.query('select token from bkcho.job_key')).rows[0].token;
  await pool.query('update bkcho.plans set due=1 where id=$1', [plan.id]);
  await post(a.c, 'tick', {}, 200, { 'x-job-key': token });
  assert.equal((await letters()).at(-1).kind, 'audio');
  assert.equal((await b.c.get('/api/media/' + plan.image)).status(), 200);
  console.log(
    'Passed one-off effect override, immediate voice, listen once with concurrent opens, and scheduled voice dispatch.',
  );
  assert.deepEqual(errors, []);
} catch (e) {
  await shot(p, 'Error');
  await shot(r, 'Other');
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await c.dispose();
  }
  await pool.end();
}
