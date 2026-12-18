import { chromium, request } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only use disposable local data');
const baseURL = 'http://localhost:3000',
  password = randomUUID(),
  users = [];
const post = async (c, route, data) => {
  const r = await c.post('/api/' + route, { data });
  assert(r.ok(), route + ': ' + r.status());
  return r.json();
};
async function create(name) {
  const c = await request.newContext({ baseURL });
  const boot = await post(c, 'session', {
    op: 'register',
    password,
    profile: {
      name,
      username: 'qa_' + randomUUID().slice(0, 8),
      pic: '',
      bio: '',
    },
  });
  const r = { c, id: boot.user.id };
  users.push(r);
  return r;
}
const sleep = (n) => new Promise((r) => setTimeout(r, n));
const letters = async (a, b) => (await (await a.c.get('/api/sync')).json()).live.rooms[b.id]?.letters || [];
const send = (a, b, text) =>
  post(a.c, 'sync', {
    op: 'room',
    peer: b.id,
    action: {
      op: 'send',
      message: { id: randomUUID(), by: a.id, at: Date.now(), text },
    },
  });
let browser;
try {
  const a = await create('Lane Alice'),
    b = await create('Lane Bea'),
    c = await create('Lane Cy');
  for (const friend of [b, c]) {
    await post(a.c, 'social', { op: 'invite', peer: friend.id });
    await post(friend.c, 'social', { op: 'accept', peer: a.id });
    await send(friend, a, 'Start with ' + friend.id);
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  const p = await browser.newPage({
    baseURL,
    viewport: { width: 1360, height: 840 },
    storageState: await a.c.storageState(),
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('/');
  const open = async (name) => {
    await p.locator('.convo-inner').filter({ hasText: name }).click();
    await p.locator('.composer textarea').waitFor();
  };
  const type = async (text) => {
    await p.locator('.composer textarea').fill(text);
    await p.getByRole('button', { name: 'Send', exact: true }).last().click();
  };
  await open('Lane Bea');
  let stalled = false,
    resumed = false,
    seen = false;
  await p.route('**/api/sync', async (route) => {
    const body = route.request().method() === 'POST' ? route.request().postDataJSON() : null;
    if (body?.peer === b.id && (body.op === 'texts' || body.action?.op === 'send') && !resumed) {
      stalled = true;
      await sleep(9000);
      return route.abort('connectionreset').catch(() => {});
    }
    if (body?.peer === c.id && body.action?.op === 'send' && !seen) {
      seen = true;
      await route.fetch();
      await sleep(8000);
      return route.abort('connectionreset').catch(() => {});
    }
    return route.continue();
  });
  await type('Stalled peer');
  await p.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith('bc-outbox-v1:')));
  while (!stalled) await sleep(20);
  await open('Lane Cy');
  const at = Date.now();
  await type('Committed without HTTP');
  await type('Second healthy message');
  // Healthy lane and both acknowledgements must finish before the held HTTP response.
  await p
    .locator('.receipt')
    .last()
    .filter({ hasText: /Sent|Delivered|Read/ })
    .waitFor({ timeout: 5000 });
  assert(Date.now() - at < 6000);
  assert.deepEqual(
    (await letters(a, c)).slice(-2).map((m) => m.text),
    ['Committed without HTTP', 'Second healthy message'],
  );
  assert.equal((await letters(a, b)).length, 1);
  assert(seen);
  resumed = true;
  await p.evaluate(() => window.dispatchEvent(new Event('bc:retry-outbox')));
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && (await letters(a, b)).length < 2) await sleep(250);
  assert.equal((await letters(a, b)).at(-1).text, 'Stalled peer');
  assert.equal((await letters(a, b)).filter((m) => m.text === 'Stalled peer').length, 1);
  assert.deepEqual(errors, []);
  console.log('Independent send lanes, live commit ACK before hung HTTP, retry without duplicates passed.');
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
