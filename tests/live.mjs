import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

// Use a disposable local database. The test creates two temporary accounts and removes both in finally.
const target = new URL(process.env.TEST_URL || 'http://localhost:3000');
if (!['127.0.0.1', 'localhost'].includes(target.hostname)) throw new Error('Use a local test deployment.');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const password = randomUUID();
const accounts = [];
async function client(index) {
  const page = await browser.newPage({ viewport: { width: 393 + index * 6, height: 852 } });
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole('button', { name, exact: true }).last();
  const post = async (data) => {
    const r = await page.request.post(new URL('/api/session', target).href, { data });
    assert.ok(r.ok(), String(r.status()));
    return r.json();
  };
  await page.goto(target.href, { waitUntil: 'domcontentloaded' });
  const username = 'qa_' + randomUUID().slice(0, 8);
  const { user } = await post({
    op: 'register',
    profile: { name: 'Live QA ' + index, pic: '', bio: '', username },
    password,
  });
  accounts.push({ post, user });
  const stream = page.waitForResponse((r) => r.url().endsWith('/api/live') && r.ok());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await stream;
  const draw = async (x, y) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 88, y + 101, { steps: 13 });
  };
  return { page, user, button, draw };
}
try {
  const a = await client(0),
    b = await client(1);
  await a.button('Find People').click();
  await a.page.getByPlaceholder('Search name or @username').fill('@' + b.user.username);
  await a.page.locator('.discovery-user .person-pick').first().click();
  await a.button('Send Love Space Request').click();
  await b.button('Filter messages').click();
  await b.page.getByRole('menuitemradio', { name: 'Spam' }).click();
  await b.page.locator('.convo-inner', { hasText: a.user.name }).first().click();
  await b.button('Accept').click();
  await a.page.locator('.request-card').waitFor({ state: 'hidden' });
  await a.button('Add').click();
  await a.button('Live Draw').click();
  await a.page.getByTitle('Rainbow', { exact: true }).click();
  await a.draw(59, 282);
  await b.page.waitForFunction(() => document.querySelector('.pen-location')?.style.opacity === '1');
  await b.page.locator('.join-artist').click();
  await b.page.getByTitle('Marker', { exact: true }).click();
  await b.draw(197, 311);
  await a.page.waitForFunction(() => document.querySelector('.pen-location')?.style.opacity === '1');
  await Promise.all([a.page.mouse.up(), b.page.mouse.up()]);
  await a.page.waitForFunction(
    async (id) => {
      const { live } = await (await fetch('/api/sync')).json();
      return live.rooms[id].drawing.length === 2 && live.rooms[id].letters.length === 0;
    },
    b.user.id,
    { polling: 250 },
  );
  for (const c of [a, b]) {
    await c.button('Done').click();
    await c.button('Contact Info').click();
    await c.button('Love Space').click();
    await c.button('Our Pet').click();
  }
  await a.button('Adopt Together').click();
  await b.button('Feed').waitFor();
  await Promise.all([a.button('Feed').click(), b.button('Feed').click()]);
  await b.page.waitForFunction(
    async (id) => {
      const { live } = await (await fetch('/api/sync')).json();
      return live.rooms[id].bond.pet.growth === 24;
    },
    a.user.id,
    { polling: 260 },
  );
  await b.page.locator('.sheet-x').last().click();
  await b.page.locator('.sheet-out').waitFor({ state: 'detached' });
  await b.button('Contact Info').click();
  await b.button('Unmatch').click();
  await b.page.locator('.confirm .red').click();
  await a.page.waitForFunction(
    async (id) => !(await (await fetch('/api/sync')).json()).live.rooms[id].bond.active,
    b.user.id,
  );
  console.log('Passed account discovery, consent, simultaneous preview strokes, co-care, and unmatching.');
} finally {
  try {
    for (const a of accounts) {
      const current = await a.post({ op: 'start' });
      if (current.user.id === a.user.id) await a.post({ op: 'deleteAccount', confirmation: 'DELETE', password });
    }
  } finally {
    await browser.close();
  }
}
