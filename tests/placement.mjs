import { request, chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';

assert.equal(new URL(process.env.DATABASE_URL).hostname, '127.0.0.1', 'Only use disposable local data');
const baseURL = 'http://localhost:3000',
  password = randomUUID(),
  accounts = [];
const post = async (c, path, data) => {
  const r = await c.post('/api/' + path, { data });
  assert(r.ok(), path + ' ' + r.status() + ' ' + (r.ok() ? '' : await r.text()));
  return r.json();
};
async function account(name) {
  const c = await request.newContext({ baseURL });
  const { user } = await post(c, 'session', {
    op: 'register',
    password,
    profile: { name, username: 'qa_' + randomUUID().slice(0, 8), bio: '', pic: '' },
  });
  const a = { c, id: user.id };
  accounts.push(a);
  return a;
}
const btn = (p, name) => p.getByRole('button', { name, exact: true }).last();
const later = async (fn) => {
  for (let i = 0; i < 60; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 120));
  }
  throw Error('Did not sync');
};
let browser;
try {
  const a = await account('Touch River'),
    b = await account('Touch June');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  const source = randomUUID(),
    target = randomUUID();
  const send = (id, message) =>
    post(a.c, 'sync', {
      op: 'room',
      peer: b.id,
      action: { op: 'send', message: { id, by: a.id, at: Date.now(), ...message } },
    });
  await send(source, { text: 'Original source' });
  await send(target, { text: 'Different destination' });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = async (u, width) => {
    const p = await browser.newPage({
      baseURL,
      viewport: { width, height: 840 },
      hasTouch: width < 800,
      storageState: await u.c.storageState(),
      serviceWorkers: 'block',
    });
    p.setDefaultTimeout(12000);
    await p.goto('/');
    await p.locator('.convo-inner').first().click();
    await p.locator('.composer textarea').waitFor();
    return p;
  };
  const r = await page(b, 390),
    p = await page(a, 1200);
  const cdp = await r.context().newCDPSession(r);
  const touch = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
  const center = async (el) => {
    const r = await el.boundingBox();
    assert(r);
    return [r.x + r.width / 2, r.y + r.height / 2, 1];
  };
  const hold = async (el) => {
    await el.scrollIntoViewIfNeeded();
    const at = await center(el);
    await touch('touchStart', [at]);
    await r.locator('.sticker-drag-art').waitFor();
    return at;
  };
  const move = async (from, to) => {
    for (let i = 1; i <= 12; i++)
      await touch('touchMove', [[from[0] + ((to[0] - from[0]) * i) / 12, from[1] + ((to[1] - from[1]) * i) / 12, 1]]);
  };
  const room = async () => (await (await a.c.get('/api/sync')).json()).live.rooms[b.id];
  const placementMap = async () => (await room()).letters.find((m) => m.id === source).placements || {};
  const message = r.locator('#letter-' + source + ' .msg-bubble');
  await message.click({ button: 'right' });
  await btn(r, 'React').tap();
  await btn(r, 'Love').tap();
  const token = btn(r, 'Kiss and blush');
  const from = await hold(token);
  const to = await center(r.locator('#letter-' + target + ' .msg-bubble'));
  await move(from, to);
  // The artwork itself is now under the active touch, not a toolbar preview.
  const ghost = await r.locator('.sticker-drag-art').boundingBox();
  assert(Math.abs(ghost.x + ghost.width / 2 - to[0]) < 5);
  await touch('touchEnd', []);
  await p.locator('#letter-' + target + ' .sticker-on').waitFor();
  await later(async () => Object.keys(await placementMap()).length === 1);
  const firstKey = Object.keys(await placementMap())[0];
  assert.equal((await placementMap())[firstKey].target, target);

  await message.click({ button: 'right' });
  const quick = btn(r, '😂');
  const q = await hold(quick);
  const spot = await r.locator('.chat-scroll').evaluate((el) => {
    const b = el.getBoundingClientRect(),
      h = document.querySelector('.chat-header').getBoundingClientRect();
    return [b.left + b.width * 0.72, h.bottom + (b.bottom - h.bottom) * 0.45, 1];
  });
  await move(q, spot);
  await touch('touchEnd', []);
  await later(async () => Object.keys(await placementMap()).length === 2);
  await p.locator('.chat-sticker-layer .sticker-on').waitFor();
  assert.equal(await p.locator('#letter-' + target + ' .sticker-on').count(), 1);

  // Resize a placed sticker by holding it and spreading two fingers.
  const own = r.locator('#letter-' + target + ' .movable-sticker');
  const [x, y] = await hold(own);
  await touch('touchStart', [
    [x, y, 1],
    [x + 22, y, 2],
  ]);
  await touch('touchMove', [
    [x - 3, y, 1],
    [x + 25, y, 2],
  ]);
  await touch('touchMove', [
    [x - 25, y, 1],
    [x + 47, y, 2],
  ]);
  await touch('touchEnd', []);
  await later(async () => (await placementMap())[firstKey].size > 72);

  // Removing only the selected sticker leaves the independently dropped one.
  const floating = r.locator('.chat-sticker-layer .movable-sticker');
  const f = await hold(floating);
  const bin = await center(r.locator('.sticker-drop-trash'));
  await move(f, bin);
  await touch('touchEnd', []);
  await later(async () => Object.keys(await placementMap()).length === 1);
  assert((await placementMap())[firstKey]);
  await p.locator('.chat-sticker-layer .sticker-on').waitFor({ state: 'detached' });
  await r.reload();
  await r.locator('.convo-inner').first().click({ button: 'right' });
  await r.locator('.peek-letter .movable-sticker').waitFor();
  const mini = r.locator('.peek-letter .movable-sticker');
  const m = await hold(mini);
  const miniBin = await center(r.locator('.sticker-drop-trash'));
  await move(m, miniBin);
  await touch('touchEnd', []);
  await later(async () => Object.keys(await placementMap()).length === 0);
  console.log('Touch hold-and-drag, independent drops, pinch, recipient sync and mini chat deletion passed');

  for (const [width, height] of [
    [240, 90],
    [90, 240],
  ]) {
    const buffer = await sharp({ create: { width, height, channels: 4, background: '#aa66cc' } })
      .png()
      .toBuffer();
    const res = await a.c.post('/api/stickers?batch=1&kind=sticker', {
      multipart: { sticker: { name: 'Aspect ' + width + '.png', mimeType: 'image/png', buffer } },
    });
    assert(res.ok(), await res.text());
    const { saved } = await res.json();
    const id = randomUUID();
    await send(id, { kind: 'sticker', sticker: 's:' + saved[0].id, text: 'Sticker' });
    const image = p.locator('#letter-' + id + ' .message-art > img');
    await image.waitFor();
    await p.waitForFunction(
      (id) => document.querySelector('#letter-' + id + ' .message-art > img')?.naturalWidth > 0,
      id,
    );
    // Read both rectangles in one frame during the incoming message animation.
    const [i, frame] = await image.evaluate((el) =>
      [el, el.parentElement].map((node) => {
        const { width, height } = node.getBoundingClientRect();
        return { width, height };
      }),
    );
    assert(Math.abs(i.width / i.height - width / height) < 0.06, JSON.stringify({ i, width, height }));
    assert(Math.abs(i.width - frame.width) < 2 && Math.abs(i.height - frame.height) < 2, JSON.stringify({ i, frame }));
  }
  console.log('Portrait and landscape sticker frames fit their artwork without letterboxing');
} finally {
  await browser?.close();
  for (const { c } of accounts) {
    await post(c, 'session', { op: 'delete', password }).catch(() => {});
    await c.dispose();
  }
}
