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
async function room(u, v) {
  const r = await u.c.get('/api/sync');
  assert(r.ok());
  return (await r.json()).live.rooms[v.id];
}
async function until(fn) {
  for (let i = 0; i < 80; i++) {
    if (await fn()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw Error('Timed out');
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
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const pc = await page(b, 1366);
  const phone = await page(a, 390);
  await pc.locator('.convo-inner').first().waitFor();
  assert.equal(await pc.locator('.club-bar').count(), 0);
  assert.equal(await pc.locator('.convo-peek-button').count(), 0);
  await pc.locator('.inbox-views').getByRole('button', { name: 'Groups', exact: true }).click();
  await button(pc, 'New group').waitFor();
  await click(pc, 'All');
  assert.equal(await pc.locator('.club-bar').count(), 0);

  await click(pc, 'Profile');
  await pc.locator('.identity-glass.no-cover').waitFor();
  assert.equal(await pc.locator('.identity-cover').count(), 0);
  await button(pc, 'Edit Profile').waitFor();
  assert.equal(await button(pc, 'Edit banners').count(), 0);
  assert.equal(await pc.locator('.profile-heading button').count(), 2);
  if (process.env.SCREENSHOTS) await pc.screenshot({ path: '../gestureProfilePC.png' });
  await button(pc, 'Set bio').click();
  await dialog(pc).locator('textarea').fill('Local profile 🌙');
  await click(dialog(pc), 'Save Bio');
  await pc.locator('.identity-bio').filter({ hasText: 'Local profile' }).waitFor();
  await button(pc, 'Create Moment').waitFor();
  await button(pc, 'Find people').waitFor();
  await pc
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: /Messages/ })
    .click();

  await pc.locator('.convo-inner').first().click({ button: 'right' });
  const preview = pc.locator('.quick-preview');
  const bubble = preview.locator('.peek-letter').filter({ hasText: 'A message to react to' });
  await bubble.waitFor();
  assert.equal(await preview.locator('.peek-composer, .peek-reply, .peek-menu-toggle').count(), 0);
  const initialRead = (await room(a, b)).reads[b.id] || 0;
  await bubble.click({ delay: 520 });
  await button(preview, 'React ❤️').waitFor();
  if (process.env.SCREENSHOTS) await pc.screenshot({ path: '../gestureReactPC.png' });
  await click(preview, 'React ❤️');
  await until(async () => (await room(a, b)).letters.find((m) => m.id === id)?.reactions?.[b.id] === '❤️');
  assert.equal((await room(a, b)).reads[b.id] || 0, initialRead);
  await bubble.click({ delay: 520 });
  const heart = button(preview, 'React ❤️');
  const origin = await heart.boundingBox();
  await pc.mouse.move(origin.x + origin.width / 2, origin.y + origin.height / 2);
  await pc.mouse.down();
  await pc.locator('.sticker-drag-art').waitFor();
  const target = await bubble.boundingBox();
  await pc.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
  await pc.mouse.up();
  await bubble.locator('.sticker-on').waitFor();
  await until(async () =>
    Object.keys((await room(a, b)).letters.find((m) => m.id === id)?.placements || {}).some((k) =>
      k.startsWith(b.id + ':'),
    ),
  );
  assert.equal((await room(a, b)).reads[b.id] || 0, initialRead);
  // Double click the text, clear of the new draggable heart.
  await bubble.dblclick({ position: { x: 12, y: 16 } });
  await preview.getByLabel('Quick reply', { exact: true }).fill('Desktop reply');
  await click(preview, 'Send quick reply');
  await until(async () => (await room(a, b)).letters.some((m) => m.reply === id && m.text === 'Desktop reply'));
  await preview.locator('.peek-composer').waitFor({ state: 'hidden' });
  assert.equal(await pc.locator('.chat.full').count(), 0);
  await click(preview, 'Close');

  const touch = await phone.context().newCDPSession(phone);
  async function hold(locator) {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    });
    await phone.waitForTimeout(540);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await hold(phone.locator('.convo-inner').first());
  await phone.waitForTimeout(350);
  const mini = phone.locator('.quick-preview');
  const mobileBubble = mini.locator('.peek-letter:not(.own)').filter({ hasText: 'Desktop reply' });
  await mobileBubble.waitFor();
  await mobileBubble.scrollIntoViewIfNeeded();
  const rect = await mobileBubble.boundingBox();
  await phone.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
  assert.equal(await mini.locator('.peek-composer').count(), 0);
  await phone.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await mini.getByLabel('Quick reply', { exact: true }).fill('Touch reply');
  if (process.env.SCREENSHOTS) await phone.screenshot({ path: '../gestureReplyPhone.png' });
  await click(mini, 'Send quick reply');
  await until(async () => (await room(a, b)).letters.some((m) => m.text === 'Touch reply' && m.reply));
  await mini.locator('.peek-composer').waitFor({ state: 'hidden' });
  await hold(mobileBubble);
  await phone.waitForTimeout(150);
  await button(mini, 'React 😂').waitFor();
  await click(mini, 'More emoji');
  await click(phone.locator('.reaction-sheet'), '🥰');
  await until(async () =>
    (await room(a, b)).letters.some((m) => m.text === 'Desktop reply' && m.reactions?.[a.id] === '🥰'),
  );
  await click(mini, 'Close');

  await pc.locator('.convo-inner').first().click();
  await click(pc, 'Contact Info');
  await dialog(pc).locator('.identity-glass.no-cover').waitFor();
  assert.equal(await dialog(pc).locator('.identity-cover, .personal-name, .nick-form').count(), 0);
  await click(dialog(pc), 'Chat options');
  await click(dialog(pc), 'Set nickname');
  await dialog(pc).getByRole('textbox', { name: 'Nickname', exact: true }).fill('Moon');
  await click(dialog(pc), 'Save');
  await pc.locator('.name-chip').filter({ hasText: 'Moon' }).waitFor();
  await until(async () => (await post(b.c, 'session', { op: 'start' })).desk.prefs[a.id]?.nickname === 'Moon');
  await pc.reload();
  await pc.locator('.convo-inner').filter({ hasText: 'Moon' }).click();
  await pc.locator('.name-chip').filter({ hasText: 'Moon' }).waitFor();
  await click(pc, 'Contact Info');
  await dialog(pc).locator('.personal-name').filter({ hasText: 'Moon' }).waitFor();
  await click(dialog(pc), 'Change nickname');
  await click(dialog(pc), 'Remove nickname');
  await dialog(pc).locator('.identity-glass.no-cover').waitFor();
  assert.equal(await dialog(pc).locator('.personal-name').count(), 0);
  await click(dialog(pc), 'Close');
  await pc.locator('.name-chip').filter({ hasText: 'Aster' }).waitFor();
  await until(async () => !(await post(b.c, 'session', { op: 'start' })).desk.prefs[a.id]?.nickname);
  assert.deepEqual(errors, []);
  console.log(
    'Passed coverless profiles, Groups-only creation, no inbox ellipses, desktop and touch replies, reactions without read, nickname add/remove.',
  );
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password, confirmation: 'DELETE' });
    await c.dispose();
  }
}
