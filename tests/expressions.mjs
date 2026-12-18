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
    await p.goto('/');
    await open(p);
    return p;
  }
  p = await page(a, 1360);
  r = await page(b, 390);
  const shot = async (page, title) => {
    if (!process.env.SCREENSHOTS) return;
    await page.waitForTimeout(480);
    await page.screenshot({ path: '../expressions-' + title + '.png' });
  };
  await btn(r, 'Emoji').click();
  await r.locator('.emoji-keys .polished').first().waitFor();
  await shot(r, 'Keyboard');
  await btn(r, 'Couples').click();
  await shot(r, 'Couples');
  for (const [width, height] of [
    [320, 640],
    [768, 980],
    [390, 840],
  ]) {
    await r.setViewportSize({ width, height });
    await shot(r, 'Couples-' + width);
    const tabs = r.locator('.expression-tabs');
    assert(await tabs.evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
    const backspace = await btn(r, 'Backspace').boundingBox();
    assert(backspace && backspace.y + backspace.height <= height + 1);
  }
  await btn(r, 'Cheek to cheek').click();
  assert.equal(await draft(r).inputValue(), '🥰\u200d🫂');
  await r.locator('.draft-expressions .affection').waitFor();
  await btn(r, 'Backspace').click();
  assert.equal(await draft(r).inputValue(), '');
  await btn(r, 'Tease').click();
  await btn(r, 'Send').click();
  const tease = p.locator('.solo-glyph .affection[aria-label="Tease"]');
  await tease.waitFor();
  assert.equal(await tease.textContent(), '😋\u200d👅');
  assert.equal((await room(a, b)).letters.at(-1).text, '😋\u200d👅');
  assert.deepEqual(await tease.evaluate((n) => getComputedStyle(n).animationIterationCount), '1, 3');
  console.log('Couples preview, backspace, delivery and finite animation passed');
  await btn(p, 'Emoji').click();
  await btn(p, 'Fun faces').click();
  await p.locator('.emoji-keys .fun-face').first().waitFor();
  await shot(p, 'Fun');
  for (const count of [192, 225]) {
    await p.locator('.emoji-scroll').evaluate((n) => (n.scrollTop = n.scrollHeight));
    await p
      .locator('.emoji-keys .fun-face')
      .nth(count - 1)
      .waitFor({ state: 'attached' });
  }
  await btn(p, 'Lovestruck kiss').click();
  await btn(p, 'Send').click();
  const fun = r.locator('.solo-glyph .fun-face');
  await fun.waitFor();
  assert.equal(await fun.getAttribute('aria-label'), 'Lovestruck kiss');
  await shot(r, 'Sent');
  await btn(r, 'Emoji').click();
  await r.getByLabel('Search emoji').fill('tongue');
  await r.locator('.emoji-keys .tongue').waitFor();
  await btn(r, 'Little trouble').waitFor();
  await btn(r, 'Animated').click();
  await shot(r, 'Animated');
  await btn(r, 'Close emoji').click();
  console.log('Fun faces, pagination, search and animated tab passed');
  const original = (await room(a, b)).letters[0];
  await p.locator('#letter-' + original.id + ' .msg-bubble').click({ delay: 540 });
  await btn(p, 'More emoji').click();
  await btn(p, 'Couples').click();
  await btn(p, 'Double kiss').click();
  await r.locator('.reactions .affection[aria-label="Double kiss"]').waitFor();
  await r.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await fun.evaluate((n) => getComputedStyle(n).animationName), 'none');
  await p.reload();
  await open(p);
  await tease.waitFor();
  await draft(p).fill('Hi ' + (await tease.textContent()) + ' 👩🏾‍❤️‍💋‍👨🏼 🇮🇳');
  await btn(p, 'Send').click();
  const mixed = r.locator('.typed-text').filter({ hasText: 'Hi ' }).last();
  await mixed.waitFor();
  assert.equal(await mixed.locator('.liquid-gem').count(), 3);
  assert.equal(await mixed.locator('.affection').count(), 1);
  console.log('Reaction, reduced motion, reload, mixed emoji sequences passed');
  await p.reload();
  await r.reload();
  await p.locator('.inbox-views').getByRole('button', { name: 'Groups', exact: true }).click();
  await btn(p, 'New group').click();
  await p.getByPlaceholder('Group name').fill('Midnight Club');
  await p.locator('.club-pick').first().click();
  await btn(p, 'Create group').click();
  await p.getByPlaceholder('Group message').waitFor();
  await btn(r, 'Join group').click();
  await r.getByPlaceholder('Group message').waitFor();
  await btn(r, 'Group emoji').click();
  await btn(r, 'Couples').click();
  await btn(r, 'Heart squeeze').click();
  await shot(r, 'Group');
  await btn(r, 'Send to group').click();
  await p.locator('.club-expression .affection[aria-label="Heart squeeze"]').waitFor();
  await p.locator('.club-expression').click();
  await btn(p, 'More group reactions').click();
  await btn(p, 'Fun faces').click();
  await btn(p, 'Lovestruck kiss').click();
  await r.locator('.club-item small .fun-face').waitFor();
  assert.deepEqual(errors, []);
  console.log('Group delivery passed');
} catch (e) {
  if (p) await p.screenshot({ path: '../expressions-fail-desktop.png' }).catch(() => {});
  if (r) await r.screenshot({ path: '../expressions-fail-phone.png' }).catch(() => {});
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
