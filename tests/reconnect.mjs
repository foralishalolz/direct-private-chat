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
  await page.goto(target.href);
  const button = (name) => page.getByRole('button', { name, exact: true }).last();
  const out = await post({
    op: 'register',
    profile: { username, name: 'Test connection', pic: '', bio: '' },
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
  await button('Notifications').waitFor();
  assert.equal(await page.locator('.find-cta,.welcome-inbox').count(), 0);
  assert.equal((await post({ op: 'start' })).user.id, account);
  assert.equal(await page.evaluate(() => performance.timeOrigin), nav);
  console.log('Private sign-in challenge passed without a page refresh.');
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
