import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const target = new URL(process.env.TEST_URL || 'http://localhost:3000');
if (!['localhost', '127.0.0.1'].includes(target.hostname)) throw Error('Use a disposable local deployment.');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 393, height: 842 } });
const post = async (data) => {
  const r = await page.request.post(new URL('/api/session', target).href, { data });
  assert(r.ok(), String(r.status()));
  return r.json();
};
const password = randomUUID(),
  username = 'qa_' + randomUUID().slice(0, 8);
let account;
try {
  const start = page.waitForResponse((r) => r.url().endsWith('/api/session') && r.ok());
  await page.goto(target.href);
  await start;
  const button = (name) => page.getByRole('button', { name, exact: true }).last();
  await page.locator('.pinned').first().click();
  await page.locator('[aria-label=bitchat]').fill('Hello again');
  await button('Send').click();
  await page.waitForTimeout(500);
  const recovered = page.waitForResponse(
    (r) => r.url().endsWith('/api/session') && r.request().postDataJSON().op === 'check' && r.ok(),
  );
  await page.context().clearCookies();
  await button('Back').click();
  await recovered;
  await page.locator('.pinned').first().click();
  await page
    .locator('.typed-text')
    .getByText('Hello again', { exact: true })
    .or(page.locator('.typed-text', { hasText: 'Hello again' }))
    .first()
    .waitFor();
  const out = await post({
    op: 'register',
    profile: { username, name: 'Test connection', pic: '/media/mia.webp', bio: '' },
    password,
  });
  account = out.user.id;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await button('Find People').waitFor();
  await page.waitForTimeout(800);
  const nav = await page.evaluate(() => performance.timeOrigin);
  await page.context().clearCookies();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await button('Sign In').click();
  await page.getByPlaceholder('@username').fill(username);
  await page.locator('input[type=password]').fill(password);
  await button('Sign In').click();
  await button('Find People').waitFor();
  assert.equal((await post({ op: 'start' })).user.id, account);
  assert.equal(await page.evaluate(() => performance.timeOrigin), nav);
  console.log('Guest reconnect and private sign-in challenge passed without a page refresh.');
} finally {
  try {
    if (account) {
      const data = await post({ op: 'login', username, password });
      if (data.user.id === account) await post({ op: 'deleteAccount', confirmation: 'DELETE', password });
    }
  } finally {
    await browser.close();
  }
}
