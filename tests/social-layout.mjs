import { readFile } from 'node:fs/promises';
import { chromium, request } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only for disposable local data');
const baseURL = 'http://localhost:3000';
const password = randomUUID();
const users = [];
const errors = [];
let browser;
async function post(c, route, data) {
  const result = await c.post('/api/' + route, { data });
  assert(result.ok(), route + ': ' + result.status() + ' ' + (await result.text()).slice(0, 180));
  return result.json();
}
async function register(name) {
  const c = await request.newContext({ baseURL });
  const boot = await post(c, 'session', {
    op: 'register',
    password,
    profile: { name, username: 'qa_' + randomUUID().slice(0, 8), pic: '', bio: '' },
  });
  const result = { c, id: boot.user.id };
  users.push(result);
  return result;
}
const button = (p, name) => p.getByRole('button', { name, exact: true }).last();
const click = (p, name) => button(p, name).click();
const dialog = (p) => p.getByRole('dialog').last();
async function page(u, width) {
  const p = await browser.newPage({
    baseURL,
    viewport: { width, height: 830 },
    hasTouch: width < 600,
    storageState: await u.c.storageState(),
  });
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto('/');
  return p;
}
try {
  const a = await register('Aster'),
    b = await register('Mila');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  const id = randomUUID();
  await post(a.c, 'sync', {
    op: 'room',
    peer: b.id,
    action: { op: 'send', message: { id, by: a.id, at: Date.now(), text: 'A message to react to' } },
  });
  const upload = await a.c.post('/api/media?share', {
    headers: { 'Content-Type': 'image/png' },
    data: await readFile('public/app-192.png'),
  });
  assert(upload.ok());
  const moment = {
    id: randomUUID(),
    pic: (await upload.json()).url,
    text: 'Our first weekend',
    story: true,
    place: '',
  };
  await post(a.c, 'sync', { op: 'publish', post: moment });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const p = await page(a, 390);
  await click(p, 'Profile');
  await p.locator('.moment-tile').waitFor();
  const snap = async (tab, label) => {
    if (process.env.SCREENSHOTS) await tab.screenshot({ path: '../social-' + label + '.png' });
  };
  for (const width of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width, height: 815 });
    await p.waitForTimeout(275);
    assert(
      await p.locator('.profile .padded-page').evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
      'profile overflow at ' + width,
    );
    assert(
      await p.locator('.collection-nav').evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
      'collections overflow at ' + width,
    );
    await snap(p, 'profile-' + width);
  }
  await p.setViewportSize({ width: 390, height: 830 });
  const slide = async (from, to) => {
    const nav = p.getByRole('navigation', { name: 'Main' });
    const points = await Promise.all([from, to].map((name) => button(nav, name).boundingBox()));
    const [a, b] = points.map((rect) => [rect.x + rect.width / 2, rect.y + rect.height / 2]);
    await p.mouse.move(...a);
    await p.mouse.down();
    await p.mouse.move(b[0], b[1], { steps: 9 });
    await p.mouse.up();
    await nav.locator('button[aria-current="page"][aria-label="' + to + '"]').waitFor();
  };
  await slide('Profile', 'Phone');
  await slide('Phone', 'Profile');
  assert.equal(await p.locator('.profile-heading button').count(), 2);
  assert.equal(await p.locator('.profile-actions button').count(), 3);
  assert.equal(await p.locator('.profile-insights,.highlight-strip,.profile-find,.track-note').count(), 0);
  assert.equal(await button(p, 'Profile menu').count(), 0);
  assert.deepEqual(await p.locator('.profile-counts b').allTextContents(), ['1', '1', '0']);
  await p.locator('.friends-link').click();
  await dialog(p).getByText('Mila', { exact: false }).first().waitFor();
  await click(dialog(p), 'Back');
  await click(p, 'Add profile photo');
  await p.locator('.picture-change').waitFor();
  await click(dialog(p), 'Back');
  await click(p, 'Settings');
  await p.getByPlaceholder('Search settings').waitFor();
  await p.waitForTimeout(250);
  await snap(p, 'settings');
  await click(dialog(p), 'Notifications');
  for (const name of ['In-app banners', 'Banner previews', 'Message sounds'])
    await dialog(p).getByRole('switch', { name, exact: true }).waitFor();
  await click(dialog(p), 'Back');
  await click(dialog(p), 'Device and media');
  await dialog(p).getByRole('switch', { name: 'Motion effects' }).waitFor();
  await click(dialog(p), 'Back');
  await p.getByPlaceholder('Search settings').fill('receipts');
  await dialog(p).getByRole('switch', { name: 'Read receipts' }).waitFor();
  await click(dialog(p), 'Back');
  await click(p, 'Highlights');
  await click(p, 'Add Highlight');
  await dialog(p).locator('.picture-grid button').first().click();
  await button(p, 'Remove from Highlights').waitFor();
  await click(p, 'My Moments');
  await click(p, 'Remove from Highlights');
  await click(p, 'Add to Highlights');
  await click(p, 'Highlights');
  await button(p, 'Remove from Highlights').waitFor();
  await click(p, 'Saved');
  await p.getByText('No saved moments').waitFor();
  await click(p, 'My Moments');
  await click(p, 'Settings');
  await p.getByRole('switch', { name: 'Dark mode', exact: true }).click();
  await click(dialog(p), 'Back');
  await p.locator('.activity-settings').waitFor({ state: 'hidden' });
  await p.setViewportSize({ width: 390, height: 840 });
  await p.locator('.stage:not(.dark)').waitFor();
  await p.waitForTimeout(330);
  await snap(p, 'light');
  await click(p, 'Messages');
  await p.locator('.convo-inner').first().waitFor();
  await p.waitForTimeout(330);
  await snap(p, 'list');
  await p.locator('.convo-inner').first().click();
  await p.locator('.msg-bubble').first().waitFor();
  await p.waitForTimeout(330);
  await snap(p, 'thread');
  const classic = p.locator('.chat.crystal.scene-16');
  assert(
    (await classic.locator('.wallpaper').evaluate((el) => getComputedStyle(el).backgroundImage)).includes(
      'violet-silk.webp',
    ),
  );
  assert.equal(await classic.locator('.cluster-time').count(), 0);
  await classic.locator('.msg-bubble time.sr-only').first().waitFor({ state: 'attached' });
  await click(p, 'Back');
  await click(p, 'Moments');
  await p.locator('.post-body').first().waitFor();
  await snap(p, 'feed');
  await p.locator('.post-name').click();
  await p.locator('.identity-glass').waitFor();
  const visitor = await page(b, 390);
  await visitor.locator('.convo-inner').first().click();
  await visitor.locator('.msg-bubble').first().waitFor();
  await visitor.waitForTimeout(330);
  await snap(visitor, 'thread-dark');
  assert(
    (await visitor.locator('.chat .wallpaper').evaluate((el) => getComputedStyle(el).backgroundImage)).includes(
      'violet-silk.webp',
    ),
  );
  await click(visitor, 'Contact Info');
  await visitor.locator('.visitor-highlights img').waitFor();
  for (const label of ['Journal', 'Live notes', 'Play together', 'Message'])
    await button(dialog(visitor), label).waitFor();
  await visitor.waitForTimeout(310);
  await snap(visitor, 'contact');
  await visitor.locator('.visitor-highlights button').first().click();
  await visitor.locator('.post-viewer').waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'Responsive profile, collection controls, dark and light themes, shared highlights and visitor activities passed.',
  );
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password, confirmation: 'DELETE' });
    await c.dispose();
  }
}
