import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { chromium, request } from 'playwright';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only for disposable local data');
const baseURL = 'http://localhost:3000';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });

const post = async (ctx, path, data) => {
  const res = await ctx.post('/api/' + path, { data });
  assert(res.ok(), path + ' ' + res.status() + ' ' + (await res.text()).slice(0, 110));
  return res.json();
};
const live = async (ctx) => (await (await ctx.get('/api/sync')).json()).live;
const reg = async (name) => {
  const c = await request.newContext({ baseURL });
  const { user } = await post(c, 'session', {
    op: 'register',
    password: randomUUID(),
    profile: { name, username: 'qa_' + randomUUID().slice(0, 8), pic: '', bio: '' },
  });
  return { c, id: user.id };
};
const errors = [];
const page = async (u) => {
  const p = await browser.newPage({
    baseURL,
    storageState: await u.c.storageState(),
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
};
const click = (p, name) => p.getByRole('button', { name, exact: true }).last().click();
try {
  const a = await reg('Violet'),
    b = await reg('Sage');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  const p = await page(a),
    q = await page(b);
  const contacts = (await live(a.c)).people;
  assert.equal(contacts.find((x) => x.id === b.id)?.friendCount, 1);
  await p.goto('/');
  await click(p, 'New chat');
  await click(p, 'New community');
  await p.getByLabel('Community name').fill('Weekend');
  await p.locator('.club-pick').first().click();
  await click(p, 'Create community');
  await p.getByLabel('Group message').waitFor();
  await q.goto('/');
  await click(q, 'COM');
  await click(q, 'Join group');
  await q.getByLabel('Group message').fill('See you on Saturday!');
  await click(q, 'Send to group');
  await p.locator('.club-log').getByText('See you on Saturday!').waitFor({ timeout: 15000 });
  const box1 = await p.locator('.group-identity').boundingBox();
  const box2 = await p.locator('.group-tabs').boundingBox();
  assert(box1.y + box1.height <= box2.y + 1, 'Header covers group controls');
  await p.locator('.club-thread .sheet-back').click();
  await click(p, 'COM');
  await p.locator('.club-row>button').getByText('Weekend').waitFor();
  await p.locator('.com-page .toolbar button[aria-label="Create group"]').click();
  await p.getByLabel('Group name').fill('Plans');
  await p.locator('.club-pick').first().click();
  await p.locator('.club-editor .primary').last().click();
  await p.getByLabel('Group message').waitFor();
  await p.locator('.club-thread .sheet-back').click();
  await click(p, 'Chats');
  await click(p, 'New chat');
  await p.locator('.people-sheet .person-list button').filter({ hasText: 'Sage' }).first().click();
  await p.locator('.chat-person').waitFor();
  for (const width of [320, 390, 900]) {
    await p.setViewportSize({ width, height: 740 });
    await p.waitForTimeout(420);
    const name = await p.locator('.chat-person').boundingBox();
    const search = await p.locator('.thread-lookup').boundingBox();
    assert(name.x + name.width <= search.x + 1, 'Header overlaps ' + width);
    assert.equal(
      await p
        .locator('.chat-header')
        .getByRole('button', { name: /video|keypad|play|love space/i })
        .count(),
      0,
    );
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByLabel('Search conversation').fill('hello');
  await click(p, 'Close search');
  await click(p, 'Contact Info');
  await p.locator('.profile-counts').getByText('1', { exact: true }).waitFor();
  assert.equal(await p.getByRole('button', { name: /^(Play|Love Space)$/ }).count(), 0);
  assert.deepEqual(errors, []);
  console.log('Private group creation, invite, live reply, COM, contact counts, mobile and wide chat headers passed.');
} finally {
  await browser.close();
}
