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
const shot = async (page, name) => {
  if (!process.env.SCREENSHOTS || !page) return;
  await page.waitForTimeout(440);
  await page.screenshot({ path: '../pearl' + name + '.png' });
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
const later = async (test) => {
  for (let i = 0; i < 45; i++) {
    if (await test()) return;
    await new Promise((ok) => setTimeout(ok, 160));
  }
  throw Error('Change did not sync: ' + test.toString());
};
const asset = (id) => '/api/stickers?asset=' + id;
const choose = async (p, label) => {
  await p.locator('.gem-tabs').getByRole('button', { name: label, exact: true }).click();
};
try {
  const a = await create('Maya Harper'),
    b = await create('Jordan Lane'),
    c = await create('Mira Kim');
  await message(a, b, 'Meet me by the fountain');
  await message(b, a, 'I saved you a croissant 🥐');
  const letters = async () => (await get(b.c)).live.rooms[a.id].letters;
  const original = (await letters())[1];
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  p = await page(a, 390);
  await openChat(p);
  p.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('/api/stickers'))
      console.log('Asset error', response.status());
  });
  const [image, video] = await p.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.font = '83px sans-serif';
    ctx.fillText('🌷', 14, 96);
    const png = canvas.toDataURL();
    const stream = canvas.captureStream(15),
      chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stop = new Promise((ok) => (recorder.onstop = ok));
    recorder.start();
    for (let i = 0; i < 10; i++) {
      ctx.clearRect(0, 0, 128, 128);
      ctx.fillText('💜', 6 + i * 2, 95);
      await new Promise((ok) => setTimeout(ok, 70));
    }
    recorder.stop();
    await stop;
    stream.getTracks().forEach((t) => t.stop());
    return [png, Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()))];
  });
  const png = Buffer.from(image.split(',')[1], 'base64');
  const movie = Buffer.from(video);
  const open = async () => {
    await click(p, 'Emoji');
    await p.locator('.gem-tabs').waitFor();
  };
  const menu = async () => {
    await p.locator('#letter-' + original.id + ' .msg-bubble').click({ delay: 510 });
    await p.locator('.tap-bar').waitFor();
  };
  await open();
  await click(p, 'Love');
  await p.locator('.emoji-keys button').nth(65).waitFor({ state: 'attached' });
  await shot(p, 'Love');
  await p.locator('.emoji-keys button').first().click();
  await click(p, 'Close emoji');
  const input = p.locator('.composer textarea');
  assert((await input.inputValue()).length > 0);
  await input.fill('👩🏾‍❤️‍💋‍👨🏼 🇮🇳 🫶🏽');
  await click(p, 'Send');
  const large = p.locator('.big-emoji .typed-text');
  await large.waitFor();
  assert.equal(await large.locator('.liquid-gem').count(), 3);
  await large.locator('.liquid-gem').first().click();
  await p.locator('.gem-burst').waitFor({ state: 'attached' });
  await open();
  await choose(p, 'Stickers');
  await shot(p, 'Pack');
  await click(p, 'Smitten');
  await later(async () => (await letters()).at(-1).sticker === 'p:smitten');
  await menu();
  await shot(p, 'Menu');
  await click(p, 'More emoji');
  await choose(p, 'Emoji');
  assert.equal(await p.locator('.gem-tabs').getByText('Custom').count(), 0);
  await p
    .locator('input[type=file][aria-label="Upload emoji"]')
    .setInputFiles({ name: 'Tulip.png', mimeType: 'image/png', buffer: png });
  await shot(p, 'Preview');
  await click(p, 'Save emoji');
  await btn(p, 'Tulip').waitFor();
  const [flower] = await get(a.c, 'stickers');
  assert.equal(flower.kind, 'emoji');
  assert.equal((await b.c.get(asset(flower.id))).status(), 404);
  assert.equal((await c.c.get(asset(flower.id))).status(), 404);
  assert.deepEqual(await get(b.c, 'stickers'), []);
  const token = 's:' + flower.id;
  await post(b.c, 'sync', { op: 'room', peer: a.id, action: { op: 'react', id: original.id, text: token } }, 403);
  await click(p, 'Tulip');
  await later(async () => (await letters())[1]?.reactions?.[a.id] === token);
  assert.deepEqual(await (await b.c.get(asset(flower.id))).body(), png);
  assert.equal((await c.c.get(asset(flower.id))).status(), 404);
  await menu();
  await click(p, 'Decorate');
  await click(p, 'Surprise me');
  await p.getByLabel('Sticker size').fill('42');
  await p.getByLabel('Rotation').fill('18');
  await choose(p, 'Stickers');
  await click(p, 'Kiss');
  await p.locator('.stamp-target').click({ position: { x: 245, y: 30 } });
  await shot(p, 'Place');
  await click(p, 'Place sticker');
  await later(async () => (await letters())[1].decorations?.[0]?.stamp === 'p:kiss');
  const mark = (await letters())[1].decorations[0];
  assert.equal(mark.angle, 18);
  assert.equal(mark.size, 42);
  await command(b, a, { op: 'peel', id: original.id, markId: mark.id });
  assert.equal((await letters())[1].decorations.length, 1);
  await shot(p, 'Chat');
  await menu();
  await click(p, 'Decorate');
  await click(p, 'Remove decoration 1');
  await click(p, 'Close');
  await later(async () => (await letters())[1].decorations.length === 0);
  await menu();
  await p.getByRole('button', { name: /Remove reaction/ }).click();
  await later(async () => !(await letters())[1].reactions[a.id]);
  assert.equal((await b.c.get(asset(flower.id))).status(), 404);
  console.log('Graphemes, custom reaction visibility, user-specific decorations and removal passed');
  await open();
  await choose(p, 'Stickers');
  await p
    .getByLabel('Upload sticker', { exact: true })
    .setInputFiles({ name: 'Loop.webm', mimeType: 'video/webm', buffer: movie });
  await click(p, 'Save sticker');
  await btn(p, 'Loop').waitFor();
  const [loop] = await get(a.c, 'stickers');
  assert.equal(loop.kind, 'sticker');
  await click(p, 'Loop');
  await later(async () => (await letters()).at(-1).sticker === 'v:' + loop.id);
  const slice = await b.c.get(asset(loop.id), { headers: { Range: 'bytes=4-29' } });
  assert.equal(slice.status(), 206);
  assert.deepEqual(await slice.body(), movie.subarray(4, 30));
  assert.equal((await c.c.get(asset(loop.id))).status(), 404);
  r = await page(b, 360);
  await openChat(r);
  await r.waitForFunction(() => {
    const v = document.querySelector('.message-art video');
    return v?.readyState >= 2 && v.muted && v.loop;
  });
  await r.locator('.message-art video').evaluate((v) => v.parentElement.scrollIntoView());
  await r.locator('.message-art').last().click({ button: 'right' });
  await click(r, 'Save sticker');
  await later(async () => (await get(b.c, 'stickers')).length === 1);
  const saved = await post(b.c, 'stickers?copy=' + loop.id, {});
  assert.equal(saved.kind, 'sticker');
  assert.equal((await get(b.c, 'stickers')).length, 1);
  await post(c.c, 'stickers?copy=' + loop.id, {}, 404);
  await pool.query("update bkcho.stickers set created=now()-interval '3 days' where owner=$1", [a.id]);
  await p.reload();
  await openChat(p);
  await open();
  await choose(p, 'Emoji');
  assert.equal(await p.locator('.gem-tabs').getByText('Custom').count(), 0);
  await click(p, 'Tulip');
  await later(async () => (await letters()).at(-1).sticker === token);
  await r.locator('.message-art.mini img').waitFor();
  await shot(r, 'Received');
  await r.locator('.message-art.mini').last().click({ button: 'right' });
  await click(r, 'Save emoji');
  await later(async () => (await get(b.c, 'stickers')).some((x) => x.kind === 'emoji'));
  await click(p, 'Add');
  await click(p, 'Live Draw');
  await p.locator('.ink-brushes [aria-label="Emoji"]').click();
  await click(p, 'Choose drawing stamp');
  await choose(p, 'Emoji');
  assert.equal(await p.locator('.gem-tabs').getByText('Custom').count(), 0);
  await click(p, 'Tulip');
  await p.locator('.ink-layer canvas').click({ position: { x: 136, y: 312 } });
  await r.locator('.ink-piece img').waitFor();
  await shot(p, 'Draw');
  await p.locator('.ink-bar [title=Undo]').click();
  await r.locator('.ink-piece').waitFor({ state: 'detached' });
  await p.locator('.done-ink').click();
  await open();
  await choose(p, 'Stickers');
  await click(p, 'Manage saved items');
  await click(p, 'Loop');
  await click(p, 'Remove');
  await later(async () => !(await get(a.c, 'stickers')).some((row) => row.id === loop.id));
  assert.equal((await b.c.get(asset(loop.id))).status(), 200);
  console.log(
    'Muted video playback, byte ranges, save from chat, transparent re-use after 3 days, Live Draw and unsave passed',
  );
  const url = 'stickers?kind=sticker&name=QA&size=' + png.length;
  const head = { 'Content-Type': 'image/png' };
  const part = await post(a.c, url, png.subarray(0, 29), 200, head);
  assert(!(await get(a.c, 'stickers')).some((v) => v.id === part.id));
  await post(c.c, url + '&offset=29&upload=' + part.id, png.subarray(29), 409, head);
  await post(a.c, url + '&offset=29&upload=' + part.id, png.subarray(29), 200, head);
  assert.deepEqual(await (await a.c.get(asset(part.id))).body(), png);
  await post(a.c, url, Buffer.from('<svg />'), 400, head);
  await p.setViewportSize({ width: 320, height: 612 });
  await choose(p, 'Emoji');
  await click(p, 'Love');
  await shot(p, 'Compact');
  assert(
    await p
      .locator('.emoji-board')
      .evaluate(
        (el) => el.getBoundingClientRect().bottom <= window.innerHeight + 2 && el.scrollWidth <= el.clientWidth + 2,
      ),
  );
  await r.emulateMedia({ reducedMotion: 'reduce' });
  await r.waitForFunction(() => document.querySelector('.message-art video')?.paused);
  await r.locator('.message-art.mini').click();
  assert.equal(await r.locator('.gem-burst').count(), 0);
  await post(b.c, 'safety', { op: 'block', subject: a.id, on: true });
  assert.equal((await b.c.get(asset(loop.id))).status(), 404);
  assert.equal((await b.c.get(asset(flower.id))).status(), 404);
  assert.equal((await b.c.get(asset((await get(b.c, 'stickers'))[0].id))).status(), 200);
  assert.deepEqual(errors, []);
  console.log('Private account library, chunk ownership and file format checks passed');
} catch (e) {
  await shot(p, 'Error').catch(() => {});
  await shot(r, 'Error2').catch(() => {});
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await c.dispose();
  }
  await pool.end();
}
