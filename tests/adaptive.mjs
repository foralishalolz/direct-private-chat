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
  await page.screenshot({ path: '../adaptive' + name + '.png' });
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
  const a = await create('Avery Lane'),
    b = await create('Leila Moon'),
    c = await create('Morgan Park'),
    d = await create('Stranger');
  await message(b, a, 'Hi');
  await message(a, b, 'Have you heard the new track?');
  await message(c, b, 'Are we still meeting at five?');
  await message(b, c, 'See you there!');
  await message(d, b, 'Unsolicited');
  await post(b.c, 'session', {
    op: 'save',
    owner: b.id,
    desk: { ...b.boot.desk, prefs: { [a.id]: { pin: 2 }, [c.id]: { pin: 1 } } },
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  p = await page(a, 1366);
  await openChat(p);
  const status = p.locator('.receipt').last();
  await status.filter({ hasText: 'Sent' }).waitFor();
  r = await page(b, 390);
  await status.filter({ hasText: 'Delivered' }).waitFor();
  assert.equal(await r.locator('.convo-inner').count(), 0);
  assert.equal(await r.locator('.pinned').count(), 2);
  await r.locator('.pinned').first().filter({ hasText: c.boot.user.name }).waitFor();
  await p.locator('.composer textarea').fill('The acoustic version is my favorite.');
  const start = Date.now();
  await click(p, 'Send');
  await r.locator('.pinned').first().filter({ hasText: a.boot.user.name }).waitFor();
  await status.filter({ hasText: 'Delivered' }).waitFor();
  console.log('Delivered and newest pin moved first', Date.now() - start, 'ms');
  await r.locator('.pinned').first().click({ delay: 570 });
  await r.locator('.peek-sheet .peek-letter').last().filter({ hasText: 'acoustic' }).waitFor();
  await shot(r, 'Preview');
  assert.equal(await r.locator('.chat.full').count(), 0);
  assert.match(await status.innerText(), /Delivered/);
  await click(r, 'Close');
  await r.locator('.peek-sheet').waitFor({ state: 'hidden' });
  await click(r, 'Notifications');
  await click(r, 'Unread');
  await r.locator('.notice-entry').filter({ hasText: a.boot.user.name }).first().waitFor();
  await shot(r, 'Alerts');
  assert.equal(await dialog(r).getByText('Unsolicited').count(), 0);
  await click(r, 'Close');
  await r.locator('.notice-sheet').waitFor({ state: 'hidden' });
  await r.locator('.pinned').first().click();
  await status.filter({ hasText: 'Read' }).waitFor();
  await shot(p, 'Web');
  await shot(r, 'Phone');
  assert.ok(await p.locator('.thread-stack').evaluate((el) => el.clientWidth < 1366));
  await shot(p, 'Split');
  await click(p, 'Full screen chat');
  assert.equal(await p.locator('.thread-stack').evaluate((el) => el.clientWidth), 1366);
  await click(r, 'Contact Info');
  await click(dialog(r), 'Chat options');
  await click(dialog(r), 'Set nickname');
  await r.getByRole('textbox', { name: 'Nickname', exact: true }).fill('Sky');
  await click(dialog(r), 'Save');
  await r.locator('.name-chip').filter({ hasText: 'Sky' }).waitFor();
  await click(r, 'Back');
  await r.locator('.thread-stack').waitFor({ state: 'hidden' });
  await r.locator('.pinned').first().filter({ hasText: 'Sky' }).waitFor();
  await click(r, 'Filter messages');
  assert.equal(await r.getByText('Unknown Senders').count(), 0);
  await r.getByRole('menuitemradio', { name: 'Spam' }).click();
  await r.locator('.convo-inner').filter({ hasText: 'Stranger' }).waitFor();
  await r.locator('.convo-inner').click({ button: 'right' });
  await click(r, 'Move to Messages');
  await click(r, 'Filter messages');
  await r.getByRole('menuitemradio', { name: 'Messages' }).click();
  await r.locator('.convo-inner').filter({ hasText: 'Stranger' }).waitFor();
  await r.setViewportSize({ width: 820, height: 1024 });
  await shot(r, 'Tablet');
  await r.locator('.pinned').first().click();
  await shot(r, 'PadChat');
  await r.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await p.locator('.composer textarea').fill('Available for a call?');
  await click(p, 'Send');
  await status.filter({ hasText: 'Delivered' }).waitFor();
  await r.waitForTimeout(500);
  assert.match(await status.innerText(), /Delivered/);
  await r.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await status.filter({ hasText: 'Read' }).waitFor();
  console.log('Preview, spam filtering, tablet, hidden-tab delivery and visible read passed.');
  for (const glyph of ['👅', '😜', '💗']) {
    await p.locator('.composer textarea').fill(glyph);
    await click(p, 'Send');
  }
  await r.locator('.solo-glyph .tongue').waitFor();
  await r.locator('.solo-glyph .wink').waitFor();
  await r.locator('.solo-glyph .beat').waitFor();
  assert.match(
    await r.locator('.solo-glyph .tongue').evaluate((n) => getComputedStyle(n).backgroundImage),
    /tongue-live/,
  );
  await shot(r, 'Expressions');
  await click(p, 'Emoji');
  await click(p, 'Stickers');
  const png = await readFile('public/app-192.png');
  const images = Array.from({ length: 48 }, (_, i) => ({
    name: 'Pic' + i + '.png',
    mimeType: 'image/png',
    buffer: png,
  }));
  let requests = 0;
  p.on('request', (r) => {
    if (r.url().includes('/api/stickers') && r.method() === 'POST') requests++;
  });
  await p.getByLabel('Upload sticker', { exact: true }).setInputFiles(images);
  await click(p, 'Import stickers');
  await p.locator('.stamp-grid button[title]').first().waitFor({ timeout: 20000 });
  assert.equal((await get(a.c, 'stickers')).length, 48);
  console.log('Imported 48 stickers in', requests, 'requests');
  assert(requests <= 4);
  await click(p, 'Select stickers');
  await p.locator('.stamp-grid button[title]').nth(0).click();
  await p.locator('.stamp-grid button[title]').nth(1).click();
  await click(p, 'Send 2 selected');
  await r.locator('.message-art').nth(1).waitFor();
  await click(p, 'Add');
  assert.equal(await dialog(p).getByText('Poll', { exact: true }).count(), 0);
  await click(p, 'Photos');
  await dialog(p).locator('input[type=file][multiple]').setInputFiles(images.slice(0, 4));
  await click(p, 'Remove photo 2');
  await shot(p, 'Batch');
  await click(p, 'Send 3 photos');
  await r.locator('.picture-cache img').nth(2).waitFor({ timeout: 12000 });
  await r.waitForTimeout(350);
  assert(await r.locator('.chat-scroll').evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop < 5));
  const check = async (page, urls) => {
    await page.waitForFunction(
      async (urls) =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('bitchat-pictures');
          req.onsuccess = () => {
            const db = req.result;
            const read = db.transaction('files').objectStore('files').getAllKeys();
            read.onsuccess = () => {
              resolve(urls.every((u) => read.result.includes(u)));
              db.close();
            };
            read.onerror = () => reject(read.error);
          };
          req.onerror = () => reject(req.error);
        }),
      urls,
      { timeout: 12000 },
    );
  };
  const matching = (await get(b.c)).live.rooms[a.id].letters.filter((m) => m.kind === 'photo');
  await check(
    r,
    matching.map((m) => b.id + ':' + m.url),
  );
  const counts = [];
  r.on('request', (req) => {
    if (req.url().endsWith(matching.at(-1).url)) counts.push(req.url());
  });
  await r.locator('.picture-cache img').last().click();
  await r.locator('.lightbox img[src^="blob:"]').waitFor();
  await r.locator('.lightbox [aria-label=Close]').click();
  assert.equal(counts.length, 0);
  await click(r, 'Back');
  await r.locator('.thread-stack').waitFor({ state: 'hidden' });
  const arriving = async (kind, mime, buffer) => {
    const { url } = await post(a.c, 'media?peer=' + b.id, buffer, 200, {
      'Content-Type': mime,
    });
    await post(a.c, 'sync', {
      op: 'room',
      peer: b.id,
      action: {
        op: 'send',
        message: {
          id: randomUUID(),
          by: a.id,
          at: Date.now(),
          kind,
          text: 'Media test',
          url,
        },
      },
    });
    return b.id + ':' + url;
  };
  const background = await arriving('photo', 'image/png', png);
  const sound = await arriving('audio', 'audio/mpeg', Buffer.alloc(1024, 42));
  await check(r, [background, sound]);
  console.log('Solo animation, group-only poll menu, photo reuse and background photo and voice caching passed');
  assert.deepEqual(errors, []);
  console.log('Multiple stickers, photo review and ordered multi-photo delivery passed.');
} catch (e) {
  await shot(p, 'Fail');
  await shot(r, 'OtherFail');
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
