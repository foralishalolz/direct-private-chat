import { request, chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only disposable local data');
const baseURL = 'http://localhost:3000',
  password = randomUUID(),
  users = [],
  errors = [];
const post = async (c, path, data) => {
  const r = await c.post('/api/' + path, { data });
  assert(r.ok(), path + ' ' + r.status());
  return r.json();
};
async function account(name) {
  const c = await request.newContext({ baseURL });
  const { user, desk } = await post(c, 'session', {
    op: 'register',
    password,
    profile: {
      name,
      username: 'qa_' + randomUUID().slice(0, 8),
      bio: '',
      pic: '',
    },
  });
  const result = { c, id: user.id, desk };
  users.push(result);
  return result;
}
const room = async (a, b) => (await (await a.c.get('/api/sync')).json()).live.rooms[b.id];
const btn = (p, name) => p.getByRole('button', { name, exact: true }).last();
const open = async (p) => {
  await p.locator('.convo-inner').first().click();
  await p.locator('.composer textarea').waitFor();
};
const draft = (p) => p.locator('.composer textarea');
const preview = (p, value) => p.locator('.live-preview').filter({ hasText: value }).waitFor({ timeout: 20000 });
let browser, p, r;
try {
  const a = await account('River'),
    b = await account('June');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  await post(a.c, 'sync', {
    op: 'room',
    peer: b.id,
    action: {
      op: 'send',
      message: { id: randomUUID(), by: a.id, at: Date.now(), text: 'Hello' },
    },
  });
  await post(b.c, 'sync', {
    op: 'room',
    peer: a.id,
    action: { op: 'send', message: { id: randomUUID(), by: b.id, at: Date.now(), text: 'Hello back' } },
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  async function page(user, width) {
    const p = await browser.newPage({
      baseURL,
      viewport: { width, height: 840 },
      hasTouch: width < 800,
      storageState: await user.c.storageState(),
      serviceWorkers: 'block',
    });
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log('UI error', e.message);
    });
    await p.route('**/api/live', async (route) => {
      if (route.request().method() === 'GET') return route.abort('failed');
      const body = route.request().postDataJSON();
      if (body.op === 'listen') listens++;
      if (body.op === 'consent' && body.intent === 'accept' && !lost) {
        lost = true;
        await route.fetch();
        return route.abort('connectionreset');
      }
      if (body.op === 'draft' && body.kind === 'data') assert(!body.payload.includes('fallback'));
      return route.continue();
    });
    await p.goto('/');
    await open(p);
    return p;
  }
  let listens = 0,
    lost = false;
  p = await page(a, 1360);
  r = await page(b, 390);
  await btn(p, 'Live Mode').click();
  await btn(p, 'Invite to Live Mode').click();
  await btn(r, 'Join Live Mode').click();
  await p.locator('.live-mode.live').waitFor();

  await draft(p).fill('fallback on a restricted network');
  await preview(r, 'fallback on a restricted network');
  assert(lost && listens > 0);
  await draft(r).fill('fallback reply');
  await preview(p, 'fallback reply');
  const text = '🌠'.repeat(2000) + ' finished';
  await draft(r).fill(text);
  await preview(p, 'finished');
  assert.equal(await p.locator('.live-preview').textContent(), text);
  await draft(r).fill('');
  await p.locator('.live-inline.writing').waitFor({ state: 'hidden' });
  await draft(p).fill('start');
  for (let i = 0; i < 20; i++) await draft(p).fill('fallback replacement ' + i);
  await preview(r, 'fallback replacement 19');
  assert(!JSON.stringify(await room(a, b)).includes('fallback replacement'));
  console.log('Both event streams blocked, lost acceptance response, encrypted drafts and deletion recovered.');
  await r.unroute('**/api/live');
  await p.unroute('**/api/live');
  for (const tab of [p, r]) await tab.evaluate(() => window.dispatchEvent(new Event('online')));
  await draft(p).fill('restored stream');
  await preview(r, 'restored stream');
  await btn(p, 'End Live Mode').click();
  await r.locator('.live-mode').waitFor({ state: 'hidden' });
  assert.equal((await room(a, b)).consent, undefined);
  assert.deepEqual(errors, []);
  console.log('Primary stream restored and sharing revoked.');
} catch (e) {
  if (p) await p.screenshot({ path: '../fallback252-desktop.png' }).catch(() => {});
  if (r) await r.screenshot({ path: '../fallback252-phone.png' }).catch(() => {});
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', {
      op: 'deleteAccount',
      password,
      confirmation: 'DELETE',
    });
    await c.dispose();
  }
}
