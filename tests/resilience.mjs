import { chromium, request } from 'playwright';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import assert from 'node:assert/strict';
import sharp from 'sharp';
if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only use disposable local data');
const baseURL = 'http://localhost:3000',
  password = randomUUID(),
  users = [];
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const post = async (c, route, data) => {
  const r = await c.post('/api/' + route, { data });
  assert(r.ok(), route + ' ' + r.status() + ' ' + (r.ok() ? '' : (await r.text()).slice(0, 200)));
  return r.json();
};
async function user(name) {
  const c = await request.newContext({ baseURL });
  const boot = await post(c, 'session', {
    op: 'register',
    password,
    profile: {
      name,
      username: 'qa_' + randomUUID().slice(0, 8),
      pic: '',
      bio: 'Profile studio test',
    },
  });
  const result = { c, id: boot.user.id, user: boot.user };
  users.push(result);
  return result;
}
const get = async (c, route = 'sync') => {
  const r = await c.get('/api/' + route);
  assert(r.ok(), String(r.status()));
  return r.json();
};
let browser, p, r;
const errors = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true }).last();
const click = (page, name) => btn(page, name).click();
async function page(a, width) {
  const p = await browser.newPage({
    baseURL,
    viewport: { width, height: 840 },
    hasTouch: width < 800,
    storageState: await a.c.storageState(),
  });
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('/');
  return p;
}
async function shot(p, name) {
  if (process.env.SCREENSHOTS) await p.screenshot({ path: '../studio' + name + '.png' });
}
async function openChat(p) {
  await p.locator('.convo-inner').first().click();
  await p.locator('.composer textarea').waitFor();
}
const until = async (fn, ms = 35000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw Error('Condition timed out');
};
try {
  const a = await user('Aster'),
    b = await user('Mila'),
    c = await user('Clover');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  const msg = (text) => ({
    id: randomUUID(),
    by: a.id,
    at: Date.now() - 60000,
    text,
  });
  const first = Array.from({ length: 20 }, (_, i) => msg('Exact stamp ' + i));
  const sendBatch = (items) => post(a.c, 'sync', { op: 'texts', peer: b.id, items });
  const result = await sendBatch(first);
  const room = async () => (await get(a.c)).live.rooms[b.id];
  assert.deepEqual(
    result.times,
    (await room()).letters.map((x) => x.at),
  );
  const overlap = [first[3], first[17], ...Array.from({ length: 5 }, (_, i) => msg('Overlap ' + i))];
  const mixed = await sendBatch(overlap);
  const after = (await room()).letters;
  assert.equal(after.length, 25);
  assert.deepEqual(
    mixed.times,
    overlap.map((m) => after.find((x) => x.id === m.id).at),
  );
  console.log('Confirmed actual server timestamps and mixed duplicate/new batches.');
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  p = await page(a, 1360);
  r = await page(b, 390);
  await openChat(p);
  await openChat(r);
  let broken = true,
    requests = 0;
  await p.route('**/api/sync', async (route) => {
    const d = route.request().method() === 'POST' ? route.request().postDataJSON() : null;
    if (route.request().method() === 'POST' && (d?.op === 'texts' || d?.action?.op === 'send')) {
      requests++;
      if (broken) return route.abort('internetdisconnected');
    }
    return route.continue();
  });
  const texts = Array.from(
    { length: 100 },
    (_, i) => 'Pending ' + String(i).padStart(3, '0') + ' ' + (i === 40 ? '🌸'.repeat(1200) : 'quick'),
  );
  for (const t of texts) {
    await p.locator('.composer textarea').fill(t);
    await btn(p, 'Send').evaluate((n) => n.click());
  }
  const journal = () => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('bc-outbox-v1:')).length);
  assert.equal(await journal(), 100);
  assert.equal((await room()).letters.length, 25);
  await p.reload();
  await openChat(p);
  await p.locator('.chat.full').getByText(texts.at(-1), { exact: true }).waitFor();
  assert.equal(await journal(), 100);
  broken = false;
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await until(async () => (await room()).letters.length === 125);
  await until(async () => (await journal()) === 0);
  const saved = (await room()).letters.slice(25);
  assert.deepEqual(
    saved.map((m) => m.text),
    texts,
  );
  assert.equal(new Set(saved.map((m) => m.id)).size, 100);
  await r.locator('.chat.full').getByText(texts.at(-1), { exact: true }).waitFor();
  await p.locator('.receipt').last().filter({ hasText: 'Read' }).waitFor({ timeout: 12000 });
  console.log(
    '100-message burst survived total send failure, refresh, recovery, and verified ordered delivery. Requests',
    requests,
  );
  await p.getByRole('button', { name: 'Profile', exact: true }).first().click();
  await p.locator('.identity-glass.no-cover').waitFor();
  assert.equal(await p.locator('.identity-cover').count(), 0);
  assert.equal(await p.locator('.thread-stack').count(), 0);
  assert.ok(await p.locator('.identity-glass').evaluate((n) => n.clientWidth > 450));
  await shot(p, 'Desktop');
  await click(p, 'Edit Profile');
  await p.locator('.profile-extensions button').filter({ hasText: 'Music and banners' }).click();
  await click(p, 'Image banner');
  const raw = Buffer.alloc(480 * 720 * 3);
  for (let y = 0; y < 720; y++)
    for (let x = 0; x < 480; x++) {
      const i = (y * 480 + x) * 3;
      raw[i] = y < 360 ? 230 : 20;
      raw[i + 1] = y < 360 ? 40 : 200;
      raw[i + 2] = x % 255;
    }
  const png = await sharp(raw, {
    raw: { width: 480, height: 720, channels: 3 },
  })
    .png()
    .toBuffer();
  await p.getByLabel('Upload banner image').setInputFiles({ name: 'source.png', mimeType: 'image/png', buffer: png });
  await p.locator('canvas.profile-cover').waitFor();
  await p.getByLabel('Image description').fill('Two colors');
  await p.getByLabel('Caption', { exact: true }).fill('My cover');
  await p.getByLabel('Vertical position').fill('0');
  await click(p, 'Banner color ocean');
  await click(p, 'Save banner');
  await p.locator('.card-edit img').waitFor();
  let card = (await get(a.c)).user.profileBanners[0];
  const url = '/api/banners?owner=' + a.id + '&id=' + card.asset;
  assert.equal(card.crop.y, 0);
  const before = await (await b.c.get(url)).body();
  assert.equal((await sharp(before).metadata()).width, 1200);
  const original = await a.c.get(url + '&edit=1');
  assert.equal(original.status(), 200);
  assert.equal((await sharp(await original.body()).metadata()).height, 720);
  assert.equal((await b.c.get(url + '&edit=1')).status(), 404);
  await click(p, 'Edit Two colors');
  await p.locator('canvas.profile-cover').waitFor();
  assert.equal(await p.getByLabel('Vertical position').inputValue(), '0');
  await p.getByLabel('Vertical position').fill('100');
  await shot(p, 'Crop');
  await click(p, 'Save banner');
  await p.locator('.card-edit img').waitFor();
  const updated = (await get(a.c)).user.profileBanners[0];
  assert.equal(updated.asset, card.asset);
  assert.equal(updated.crop.y, 100);
  const newCrop = await (await b.c.get(url)).body();
  assert(!newCrop.equals(before));
  console.log('Image crop saved and re-edited without reupload; uncropped source protected.');
  await click(p, 'Music');
  await p.getByLabel('Music link').fill('https://example.com/song');
  await p.getByLabel('Song title').fill('Original title');
  await p.getByLabel('Artist', { exact: true }).fill('Artist');
  await click(p, 'Save banner');
  await p.locator('.card-edit').nth(1).waitFor();
  await click(p, 'Edit Original title');
  await p.getByLabel('Song title').fill('New title');
  await p.getByLabel('Artist', { exact: true }).fill('New artist');
  await click(p, 'Save banner');
  await p.locator('.card-edit').getByText('New title', { exact: true }).waitFor();
  assert.equal((await get(a.c)).user.profileBanners[1].title, 'New title');
  // Phone contact profile from the chat's identity, with friendship action.
  await r.locator('.chat-header .identity').click();
  await r.locator('.identity-cover img').waitFor();
  assert.equal(await r.locator('.identity-glass.no-cover').count(), 0);
  await btn(r, 'Friends').waitFor();
  const music = r.locator('.identity-glass a[href="https://example.com/song"]');
  await music.waitFor();
  assert.equal(await music.count(), 1);
  // The URL is unchanged during the edit, so the link can appear before
  // the other browser has synced the new title. Wait for that specific edit.
  const updatedTitle = r.locator('.identity-glass').getByText('New title', { exact: true });
  await updatedTitle.waitFor();
  assert.equal(await updatedTitle.count(), 1);
  await shot(r, 'ContactPhone');
  await click(r, 'Friends');
  await btn(r, 'Remove friend').waitFor();
  console.log('Editable music metadata and visitor friendship controls passed.');
  assert.deepEqual(errors, []);
} catch (e) {
  if (p) await shot(p, 'Fail');
  if (r) await shot(r, 'FailOther');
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
  await pool.end();
}
