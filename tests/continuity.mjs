import { readFile } from 'node:fs/promises';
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
  const profile = {
    name,
    username: 'qa_' + randomUUID().slice(0, 8),
    bio: '',
    pic: '',
  };
  const boot = await post(c, 'session', {
    op: 'register',
    profile,
    password: pass,
  });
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
      action: {
        op: 'send',
        message: { id: randomUUID(), by: u.id, at: Date.now(), text },
      },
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
    permissions: ['camera', 'microphone', 'notifications'],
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
  const a = await create('Olive'),
    b = await create('Mila'),
    c = await create('Amelia');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  await message(a, b, 'Morning');
  await message(b, a, 'Evening');
  const room = async () => (await get(a.c)).live.rooms[b.id];
  const png = await readFile('public/app-192.png');
  const photo = async () => (await post(a.c, 'media?share', png, 200, { 'Content-Type': 'image/png' })).url;
  const url = await photo(),
    unused = await photo();
  await post(a.c, 'session', {
    op: 'edit',
    profile: { ...a.boot.user, pic: url },
  });
  await pool.query('update bkcho.media set created=created-90000000 where owner=$1', [a.id]);
  await pool.query('select bkcho.prune_images()');
  assert.equal((await get(a.c)).user.pic, url);
  assert.equal((await b.c.get(url)).status(), 200);
  assert.equal((await a.c.get(unused)).status(), 404);
  console.log('Current profile survived daily cleanup. Unused upload expired.');
  const sid = randomUUID();
  const relay = {
    op: 'draft',
    peer: b.id,
    sid,
    kind: 'data',
    seq: 1,
    payload: 'QQ==',
  };
  await post(a.c, 'live', relay, 409);
  await post(a.c, 'live', { op: 'consent', peer: b.id, sid, intent: 'invite' });
  await post(a.c, 'live', { op: 'consent', peer: b.id, sid, intent: 'accept' }, 403);
  await post(a.c, 'live', relay, 409);
  await post(a.c, 'live', { op: 'consent', peer: b.id, sid, intent: 'end' });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  await pool.query('update bkcho.accounts set desk=desk||\'{"privateAccount":true}\'::jsonb where id=$1', [c.id]);
  p = await page(a, 1220);
  r = await page(b, 390);
  const home = p.locator('.inbox input').first();
  await home.fill(c.boot.user.username);
  const privateRow = p.locator('.directory-results .person-row').filter({ hasText: 'Amelia' });
  await btn(privateRow, 'Add friend').waitFor();
  assert.equal(await btn(privateRow, 'Message Amelia').count(), 0);
  await home.fill(b.boot.user.username);
  await btn(p, 'Message Mila').waitFor();
  await home.fill('');
  await openChat(p);
  await openChat(r);
  const hide = async (value) =>
    p.evaluate((hidden) => {
      if (hidden)
        Object.defineProperty(document, 'hidden', {
          value: true,
          configurable: true,
        });
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
  await r.locator('.activity-text').filter({ hasText: 'Online' }).waitFor();
  await hide(true);
  await r.locator('.activity-text').filter({ hasText: 'Last seen' }).waitFor();
  await hide(false);
  await r.locator('.activity-text').filter({ hasText: 'Online' }).waitFor();
  const field = p.locator('.composer textarea');
  await field.fill('typing');
  await r.locator('.activity-text').filter({ hasText: 'Typing' }).waitFor();
  await field.fill('');
  await r.locator('.activity-text').filter({ hasText: 'Online' }).waitFor();
  await click(p, 'Live Mode');
  await click(p, 'Invite to Live Mode');
  await click(r, 'Join Live Mode');
  await p.locator('.live-mode[data-connected="true"]').waitFor();
  assert.equal(await p.locator('.live-preview').isVisible(), false);
  const unicode = '橘'.repeat(4990) + 'Testing';
  await field.fill(unicode);
  await r.locator('.live-preview').filter({ hasText: 'Testing' }).waitFor();
  assert((await r.locator('.live-preview').textContent()).includes(unicode));
  assert(!JSON.stringify(await room()).includes('Testing'));
  await field.fill('');
  await hide(true);
  await r.locator('.live-preview').waitFor({ state: 'hidden' });
  assert((await room()).consent.accepted);
  await hide(false);
  await r.locator('.live-mode[data-connected="true"]').waitFor();
  await click(p, 'Send hug');
  await r.locator('.live-spark').waitFor();
  await p.reload();
  await openChat(p);
  await p.locator('.live-mode[data-connected="true"]').waitFor();
  await field.fill('after reload');
  await r.locator('.live-preview').filter({ hasText: 'after reload' }).waitFor();
  await field.fill('');
  await click(r, 'End Live Mode');
  await p.locator('.live-mode').waitFor({ state: 'hidden' });
  assert(!(await room()).consent);
  console.log('Mutual consent, privacy, full Unicode preview, hug, reload and revocation passed.');
  await r.waitForFunction(() => !!navigator.serviceWorker.controller);
  const dev = await r.context().newCDPSession(r);
  let registrationId;
  dev.on('ServiceWorker.workerRegistrationUpdated', (event) => {
    registrationId = event.registrations.find((v) => v.scopeURL === baseURL + '/')?.registrationId || registrationId;
  });
  await dev.send('ServiceWorker.enable');
  for (let i = 0; !registrationId && i < 20; i++) await r.waitForTimeout(100);
  assert(registrationId);
  const push = (from) =>
    dev.send('ServiceWorker.deliverPushMessage', {
      origin: baseURL,
      registrationId,
      data: JSON.stringify({
        kind: 'message',
        category: 'Messages',
        from,
        account: b.id,
      }),
    });
  await push(a.id);
  await push(c.id);
  await r.waitForFunction(
    async (id) => (await (await navigator.serviceWorker.ready).getNotifications()).some((n) => n.data.from === id),
    c.id,
  );
  assert(
    !(await r.evaluate(
      async (id) => (await (await navigator.serviceWorker.ready).getNotifications()).some((n) => n.data.from === id),
      a.id,
    )),
  );
  console.log('Online, away, draft pause and resume, selective foreground notification suppression passed.');
  const sent = Array.from({ length: 60 }, (_, i) => 'burst ' + String(i).padStart(3, '0'));
  let drop = true,
    batches = 0;
  await p.route('**/api/sync', async (route) => {
    const body = route.request().postDataJSON();
    if (body?.op === 'texts') batches++;
    if (drop && body?.action?.op === 'send') {
      drop = false;
      await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 6500));
      return route.abort('connectionreset').catch(() => {});
    }
    return route.continue();
  });
  await r.evaluate(() => {
    window.warnings = 0;
    new MutationObserver(() => {
      if (document.querySelector('.top-notifications>i,.nav-back b,.unread-dot,.app-banner')) window.warnings++;
    }).observe(document.body, { subtree: true, childList: true });
  });
  for (const text of sent) {
    await field.fill(text);
    await btn(p, 'Send').evaluate((n) => n.click());
  }
  await r.getByText(sent.at(-1), { exact: true }).last().waitFor({ timeout: 18000 });
  await p.locator('.receipt').last().filter({ hasText: 'Read' }).waitFor({ timeout: 10000 });
  assert.deepEqual(
    (await room()).letters.slice(2).map((m) => m.text),
    sent,
  );
  assert(!drop); // The live commit ACK can drain the lane before another message needs batching.
  assert.equal(await r.evaluate(() => window.warnings), 0);
  await field.fill(unicode);
  await click(p, 'Send');
  await r.locator('.typed-text').filter({ hasText: 'Testing' }).last().waitFor();
  assert((await r.locator('.typed-text').last().textContent()).includes(unicode));
  await p.unroute('**/api/sync');
  console.log(
    '60 ordered sends with dropped response, retries, live Read, no badge, long Unicode delivery. Batched requests',
    batches,
  );
  const item = await post(a.c, 'stickers?kind=sticker&name=Tulip&size=' + png.length, png, 200, {
    'Content-Type': 'image/png',
  });
  await click(p, 'Emoji');
  await click(p, 'Stickers');
  await click(p, 'New sticker pack');
  await click(p, 'Tulip');
  await click(p, 'Smitten');
  await p.getByLabel('Pack name').fill('Inside jokes');
  await click(p, 'Create pack');
  await btn(p, 'Share Inside jokes').waitFor();
  await shot(p, 'PackShelf');
  await click(p, 'Share Inside jokes');
  await btn(r, 'Save pack').waitFor();
  await shot(r, 'PackCard');
  await click(r, 'Save pack');
  await btn(r, 'Pack saved').waitFor();
  const saved = await get(b.c, 'stickers/packs');
  const received = (await get(b.c)).live.rooms[a.id].letters.findLast((m) => m.kind === 'pack');
  const repeated = await post(b.c, 'stickers/packs', {
    collect: { peer: a.id, id: received.id },
  });
  assert.equal(repeated.id, saved[0].id);
  assert.equal((await get(b.c, 'stickers/packs')).length, 1);
  await post(c.c, 'stickers/packs', { collect: { peer: a.id, id: received.id } }, 404);
  // The received copy is usable as a normal pack and keeps independent assets.
  assert.equal((await b.c.get('/api/stickers?asset=' + saved[0].items[0].slice(2))).status(), 200);
  assert.equal(saved[0].name, 'Inside jokes');
  assert.equal(saved[0].items.length, 2);
  await post(b.c, 'session', { op: 'save', owner: b.id, desk: b.boot.desk });
  assert.equal((await get(b.c, 'stickers/packs'))[0].id, saved[0].id);
  await post(a.c, 'session', {
    op: 'edit',
    profile: { ...a.boot.user, pic: '' },
  });
  await pool.query('select bkcho.prune_images()');
  assert.equal((await a.c.get(url)).status(), 404);
  assert(!saved[0].items[0].includes(item.id));
  assert.equal((await c.c.get('/api/stickers?asset=' + item.id)).status(), 404);
  await post(b.c, 'social', { op: 'invite', peer: c.id });
  await post(c.c, 'social', { op: 'accept', peer: b.id });
  await click(r, 'Share pack');
  await r.getByRole('dialog').getByText('Amelia', { exact: true }).click({ timeout: 10000 });
  const sentByFriend = async () => (await get(c.c)).live.rooms[b.id]?.letters.findLast((m) => m.kind === 'pack');
  const deadline = Date.now() + 10000;
  while (!(await sentByFriend()) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 200));
  const forwarded = await sentByFriend();
  assert.equal(forwarded.bundle.name, 'Inside jokes');
  assert.deepEqual(forwarded.bundle.items, saved[0].items);
  const thirdCopy = await post(c.c, 'stickers/packs', { collect: { peer: b.id, id: forwarded.id } });
  assert.equal(thirdCopy.items.length, 2);
  assert.notEqual(thirdCopy.items[0], saved[0].items[0]);
  console.log('Recipients can forward a saved pack to a different friend, who can save an independent copy.');

  assert.deepEqual(errors, []);
  console.log('Sticker pack creation, sharing, independent copy and access restrictions passed.');
} catch (e) {
  await shot(p, 'ContinuityFail');
  await shot(r, 'ContinuityFailOther');
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', {
      op: 'deleteAccount',
      password: pass,
      confirmation: 'DELETE',
    });
    await c.dispose();
  }
  await pool.end();
}
