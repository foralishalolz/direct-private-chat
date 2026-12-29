import { request, chromium } from 'playwright';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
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
  await page.screenshot({ path: '../creative' + name + '.png' });
};
const openChat = async (page) => {
  await page.locator('.convo-inner').first().click();
  await page.locator('.composer textarea').waitFor();
  await page.waitForTimeout(360);
};
async function page(u, width) {
  const page = await browser.newPage({
    baseURL,
    viewport: { width, height: 836 },
    permissions: ['camera', 'microphone'],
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
try {
  const a = await create('Maya Harper'),
    b = await create('Jordan Lane'),
    c = await create('Mira Kim');
  const social = (u, v, op, status = 200) => post(u.c, 'social', { peer: v.id, op }, status);
  const group = (u, op, body = {}, status = 200) => post(u.c, 'groups', { op, ...body }, status);
  await social(a, b, 'follow', 400);
  await message(a, b, 'Hey');
  await message(b, a, 'Hi');
  assert.deepEqual((await get(a.c)).live.friendships, []);
  await social(a, b, 'invite');
  await social(a, b, 'accept', 409);
  await social(a, b, 'remove');
  await social(a, b, 'invite');
  await social(b, a, 'remove');
  await social(a, b, 'invite');
  await social(b, a, 'accept');
  assert((await get(a.c)).live.friendships[0].accepted);
  assert.deepEqual((await get(a.c, 'sync?q=')).people, []);
  assert((await get(a.c, 'sync?q=' + c.boot.user.username)).people[0].id === c.id);
  await group(a, 'create', { title: 'Unknown', icon: '🪐', people: [c.id] }, 403);
  console.log('Passed explicit friendship, cancellation, decline, disabled follow and private search.');
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader'],
  });
  p = await page(a, 1280);
  r = await page(b, 360);
  await click(p, 'Phone');
  await p.locator('.favorite-rail').waitFor();
  await shot(p, 'Calls');
  await click(p, 'New call');
  await dialog(p).locator('input').first().fill(c.boot.user.username);
  await p.waitForTimeout(300);
  assert.equal(await dialog(p).locator('.person-row').count(), 0);
  await click(dialog(p), 'Close');
  await p.locator('.people-sheet').waitFor({ state: 'detached' });
  await click(p, 'Friends');
  await p.locator('.phone-users .person-row').first().waitFor();
  await click(p, 'Moments');
  await click(p, 'Duo camera');
  await click(p, 'Take first photo');
  await click(p, 'Take second photo');
  await click(p, 'Continue to Moment');
  assert.equal(await p.getByLabel('Audience', { exact: true }).inputValue(), 'friends');
  assert((await p.locator('.vault-cover').getAttribute('src')).startsWith('blob:'));
  const edits = [];
  const monitor = (req) => {
    if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/media') edits.push(req.url());
  };
  p.on('request', monitor);
  await click(p, 'Edit photo');
  await click(p, 'Text');
  await p.getByLabel('Photo text').fill('Duo');
  await click(p, 'Classic');
  await click(p, 'Use photo');
  await p.getByLabel('Write a caption').fill('Two sides');
  p.off('request', monitor);
  assert.deepEqual(edits, []);
  await click(p, 'Share Moment');
  await p.locator('.moments-page').getByText('Two sides', { exact: false }).first().waitFor();
  await shot(p, 'DuoMoment');
  assert((await get(b.c)).live.moments.some((m) => m.text === 'Two sides'));
  assert(!(await get(c.c)).live.moments.some((m) => m.text === 'Two sides'));
  console.log('Call search and Duo Moment audience restrictions passed');
  await click(p, 'Messages');
  await p.locator('.inbox input').fill(c.boot.user.username);
  const row = p.locator('.directory-results .person-row').filter({ hasText: c.boot.user.name });
  await btn(row, 'Add friend').waitFor();
  assert.equal(await btn(row, 'Follow').count(), 0);
  await p.locator('.inbox input').fill('');
  await click(p, 'New message');
  assert.equal(await dialog(p).getByText(c.boot.user.name, { exact: true }).count(), 0);
  await click(dialog(p), 'Close');
  await p.locator('.people-sheet').waitFor({ state: 'hidden' });
  await openChat(p);
  await openChat(r);
  const field = p.locator('.composer textarea'),
    other = r.locator('.composer textarea');
  await field.fill('personal draft');
  await click(p, 'Live Mode');
  await click(p, 'Invite to Live Mode');
  await p.waitForTimeout(250);
  assert.equal(await r.locator('.live-mode').count(), 0);
  await field.fill('');
  await click(p, 'Invite to Live Mode');
  await btn(r, 'Join Live Mode').waitFor();
  await shot(r, 'Offer');
  await click(r, 'Join Live Mode');
  await p.locator('.live-mode.live').waitFor();
  const packets = [];
  p.on('request', (req) => {
    if (req.url().endsWith('/api/live') && req.postData()) packets.push(req.postData());
  });
  let t = Date.now();
  await field.fill('letters on screen');
  const preview = r.locator('.live-preview');
  await preview.filter({ hasText: 'letters on screen' }).waitFor();
  console.log('First live preview in local browser', Date.now() - t, 'ms');
  await field.fill('letters');
  await preview.filter({ hasText: 'on screen' }).waitFor({ state: 'hidden' });
  await preview.filter({ hasText: 'letters' }).waitFor();
  await other.fill('Editing in both directions');
  await p.locator('.live-preview').filter({ hasText: 'both directions' }).waitFor();
  await shot(r, 'LiveMode');
  await shot(p, 'LiveDesktop');
  await field.fill('');
  await preview.waitFor({ state: 'hidden' });
  assert(packets.length > 0 && !packets.some((packet) => packet.includes('letters')));
  assert(!JSON.stringify((await get(b.c)).live).includes('letters on screen'));
  await click(r, 'End Live Mode');
  await p.locator('.live-mode').waitFor({ state: 'hidden' });
  await other.fill('');
  await field.fill('A fast message');
  t = Date.now();
  await click(p, 'Send');
  await r.locator('.typed-text').filter({ hasText: 'A fast message' }).waitFor();
  console.log('Observed sent message locally in', Date.now() - t, 'ms');
  await click(p, 'Add');
  assert.deepEqual(
    (await dialog(p).locator('.add-tools button').allTextContents()).map((t) => t.trim()),
    ['Photos', 'Videos', 'Live Draw', 'Chat options'],
  );
  await click(dialog(p), 'Close');
  await click(p, 'Open Instants');
  await btn(p, 'Screen light').waitFor();
  await click(p, 'Screen light');
  await click(p, 'Grid');
  await click(p, 'Timer');
  await click(p, 'Take first photo');
  await click(p, 'Cancel timer');
  await shot(p, 'Webcam');
  await click(p, 'Timer');
  await click(p, 'Timer');
  await click(p, 'Take first photo');
  await p.locator('.instant-inset').waitFor();
  await shot(p, 'Second');
  await click(p, 'Take second photo');
  await click(p, 'Swap photos');
  await click(p, 'Retake');
  await click(p, 'Take first photo');
  await click(p, 'Take second photo');
  await p.locator('img[alt="Instant preview"]').waitFor();
  await shot(p, 'Review');
  assert.equal(await r.locator('.once-photo:enabled').count(), 0);
  await click(p, 'Send Instant');
  await r.locator('.once-photo:enabled').last().click();
  await r.locator('.single-content img').waitFor();
  await click(dialog(r), 'Close');
  await click(r, 'Open Instants');
  await click(r, 'Take first photo');
  await shot(r, 'PhoneDuo');
  await click(r, 'Take second photo');
  await click(r, 'Send Instant');
  await p.locator('.once-photo:enabled').last().click();
  await p.locator('.single-content img').waitFor();
  await click(dialog(p), 'Close');
  console.log(
    'Passed two-way consent, encrypted updates, deletion, stop sharing, desktop camera, timer and one-view on PC.',
  );
  await p.reload();
  await r.reload();
  await p.locator('.inbox-views').getByRole('button', { name: 'Groups', exact: true }).click();
  await click(p, 'New group');
  await p.getByPlaceholder('Group name').fill('Midnight Club');
  await p.locator('.club-pick').first().click();
  await click(p, 'Create group');
  await p.getByPlaceholder('Group message').waitFor();
  const gid = (await get(a.c, 'groups')).groups[0].id;
  const detail = (u) => get(u.c, 'groups?id=' + gid);
  for (const u of [c, b]) assert.equal((await u.c.get('/api/groups?id=' + gid)).status(), 403);
  await group(c, 'send', { gid, body: 'hidden' }, 403);
  await click(r, 'Join group');
  await r.getByPlaceholder('Group message').waitFor();
  await p.getByPlaceholder('Group message').fill('Pick a day');
  await click(p, 'Group poll');
  await p.getByPlaceholder('Option 1').fill('Friday');
  await p.getByPlaceholder('Option 2').fill('Sunday');
  await click(p, 'Send to group');
  await r.locator('.club-option').first().click();
  await p.locator('.club-option').first().filter({ hasText: '1' }).waitFor();
  const mid = (await detail(a)).messages[0].id;
  await group(b, 'pin', { gid, id: mid }, 403);
  await group(a, 'pin', { gid, id: mid });
  await r.locator('.club-bubble').first().click();
  await click(r, 'Reply');
  await r.getByPlaceholder('Group message').fill('See you on Friday!');
  await click(r, 'Send to group');
  await p.locator('.club-bubble').last().filter({ hasText: 'See you on Friday!' }).waitFor();
  await shot(r, 'Group');
  await shot(p, 'GroupWide');
  const second = (await detail(a)).messages[1];
  assert.equal(second.reply, mid);
  await group(a, 'react', { gid, id: second.id, reaction: '🔥' });
  await group(a, 'edit', { gid, id: second.id, body: 'No' }, 403);
  await group(b, 'edit', { gid, id: second.id, body: 'This Friday' });
  assert.equal((await get(a.c, 'groups?id=' + gid + '&q=Friday')).messages.length, 1);
  await group(a, 'update', { gid, title: 'Friday', icon: '🪐', announcements: true });
  await group(b, 'send', { gid, body: 'No' }, 403);
  await group(a, 'promote', { gid, person: b.id });
  await group(b, 'send', { gid, body: 'Admin' });
  await group(a, 'transfer', { gid, person: b.id });
  await group(b, 'remove', { gid, person: a.id });
  assert.equal((await a.c.get('/api/groups?id=' + gid)).status(), 403);
  await group(b, 'leave', { gid });
  assert.deepEqual((await get(b.c, 'groups')).groups, []);
  // Simulate a long existing conversation without creating hundreds of separate HTTP requests.
  const letters = Array.from({ length: 600 }, (_, i) => ({
    id: randomUUID(),
    by: a.id,
    text: 'Message ' + i + ' / ' + 'extra text '.repeat(25),
    at: Date.now() - 50000 + i,
  }));
  await pool.query(
    "update bkcho.conversations set room=jsonb_set(room,'{letters}',$3::jsonb) where a=least($1::uuid,$2::uuid) and b=greatest($1::uuid,$2::uuid)",
    [a.id, b.id, JSON.stringify(letters)],
  );
  const compact = await post(a.c, 'session', { op: 'start' });
  const full = await get(a.c);
  const firstBytes = JSON.stringify(compact.live).length,
    fullBytes = JSON.stringify(full.live).length;
  assert(compact.live.partial && compact.live.rooms[b.id].letters.length === 36);
  assert.equal(full.live.rooms[b.id].letters.length, 600);
  assert(firstBytes < fullBytes / 5);
  console.log('Long conversation initial live payload versus full', firstBytes, fullBytes);
  await p.reload();
  await openChat(p);
  await p.getByText('Message 599 /', { exact: false }).last().waitFor();
  await p.locator('.chat-scroll').evaluate((n) => (n.scrollTop = 0));
  await p.getByText('Message 500 /', { exact: false }).last().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'Passed group membership, real-time polls, search, replies, moderation, admin-only posting, ownership and removal.',
  );
} catch (e) {
  await shot(p, 'NewError');
  await shot(r, 'NewOther');
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await c.dispose();
  }
  await pool.end();
}
