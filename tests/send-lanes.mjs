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

  // Simulate a proxy that loses both the POST response and the event
  // stream. A GET snapshot must release the lane before the 8s POST timeout.
  await p.unroute('**/api/sync');
  await p.addInitScript(() => {
    window.EventSource = undefined;
  });
  await p.reload();
  await open('Lane Cy');
  let committed;
  const posted = new Promise((resolve) => {
    committed = resolve;
  });
  let attempts = 0;
  let split = false;
  await p.route('**/api/sync', async (route) => {
    const req = route.request();
    const data = req.method() === 'POST' ? req.postDataJSON() : null;
    const items = data?.op === 'texts' ? data.items : data?.action?.op === 'send' ? [data.action.message] : [];
    if (items.some((m) => m.text === 'Lost both confirmations')) {
      attempts++;
      await route.fetch();
      committed();
      await sleep(9000);
      return route.abort('connectionreset').catch(() => {});
    }
    if (items.some((m) => m.text === 'Rejected item')) {
      split ||= items.length > 1;
      return route.fulfill({ status: 400, json: { error: 'Rejected item' } });
    }
    return route.continue();
  });
  await type('Lost both confirmations');
  await Promise.race([
    posted,
    sleep(5000).then(() => {
      throw Error('No message posted');
    }),
  ]);
  await type('Sent after lost confirmations');
  await p
    .locator('.receipt')
    .last()
    .filter({ hasText: /Sent|Delivered|Read/ })
    .waitFor({ timeout: 5500 });
  assert.equal(attempts, 1);
  assert.deepEqual(
    (await letters(a, c)).slice(-2).map((m) => m.text),
    ['Lost both confirmations', 'Sent after lost confirmations'],
  );

  // One invalid message in a replay must not fail its entire batch.
  await p.context().setOffline(true);
  for (const text of ['Valid before', 'Rejected item', 'Valid after']) await type(text);
  await p.waitForFunction(() => Object.keys(localStorage).filter((k) => k.startsWith('bc-outbox-v1:')).length === 3);
  await p.context().setOffline(false);
  await p
    .locator('.letter')
    .filter({ hasText: 'Rejected item' })
    .getByText('Not sent · Retry')
    .waitFor({ timeout: 10000 });
  await p
    .locator('.receipt')
    .last()
    .filter({ hasText: /Sent|Delivered|Read/ })
    .waitFor({ timeout: 5000 });
  assert(split);
  const lastThree = await p
    .locator('.chat .letter')
    .evaluateAll((nodes) => nodes.slice(-3).map((n) => n.innerText.split('\n')[0]));
  assert.deepEqual(lastThree, ['Valid before', 'Rejected item', 'Valid after']);
  assert.deepEqual(
    (await letters(a, c)).slice(-2).map((m) => m.text),
    ['Valid before', 'Valid after'],
  );
  await p.unroute('**/api/sync');
  await p.locator('.letter').filter({ hasText: 'Rejected item' }).getByText('Not sent · Retry').click();
  await p.waitForFunction(() => !Object.keys(localStorage).some((k) => k.startsWith('bc-outbox-v1:')));
  assert.equal((await letters(a, c)).filter((m) => m.text === 'Rejected item').length, 1);
  assert.deepEqual(errors, []);
  console.log('Snapshot confirmation, isolation of rejected text and manual retry passed.');

  // Simulate a connected browser whose OS still reports offline. A deliberate
  // retry must interrupt an in-flight request even before the normal timeout.
  await p.evaluate(() => Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }));
  let held, release;
  const started = new Promise((resolve) => {
    held = resolve;
  });
  const finish = new Promise((resolve) => {
    release = resolve;
  });
  let tries = 0;
  await p.route('**/api/sync', async (route) => {
    const req = route.request();
    const body = req.method() === 'POST' ? req.postDataJSON() : null;
    const items = body?.items || [body?.action?.message];
    if (items.some((m) => m?.text === 'Wake this request') && ++tries === 1) {
      held();
      await finish;
      return route.abort().catch(() => {});
    }
    return route.continue();
  });
  try {
    await type('Wake this request');
    await Promise.race([
      started,
      sleep(3500).then(() => {
        throw Error('Stale offline flag blocked send');
      }),
    ]);
    await type('Next in line');
    await p.evaluate((peer) => window.dispatchEvent(new CustomEvent('bc:retry-outbox', { detail: peer })), c.id);
    await p.waitForFunction(() => !Object.keys(localStorage).some((k) => k.startsWith('bc-outbox-v1:')), undefined, {
      timeout: 3500,
    });
    assert.deepEqual(
      (await letters(a, c)).slice(-2).map((m) => m.text),
      ['Wake this request', 'Next in line'],
    );
    assert.equal(tries, 2);
    console.log('Manual wake and recovery with stale offline flag passed.');
  } finally {
    release();
  }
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
