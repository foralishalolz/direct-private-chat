import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
const baseURL = process.env.TEST_URL || 'http://localhost:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname)) throw Error('Use a local test deployment.');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
page.setDefaultTimeout(8000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const click = (name) => page.getByRole('button', { name, exact: true }).last().click();
let password = randomUUID(),
  account;
const username = 'qa_' + randomUUID().slice(0, 8);
const post = async (data) => page.request.post('/api/session', { data });
try {
  await page.goto('/');
  for (const [width, height] of [
    [320, 568],
    [1280, 800],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator('.home-actions').waitFor();
    assert.equal(await page.locator('.landing').evaluate((el) => el.scrollWidth <= el.clientWidth), true);
    if (process.env.SCREENSHOTS) await page.screenshot({ path: '../home' + width + '.png' });
  }
  assert.equal((await page.context().cookies()).filter((c) => c.name === 'bc_device').length, 0);
  await click('Create Account');
  await page.locator('#entry-name').fill('Home Test');
  await page.locator('#entry-username').fill(username);
  await page.locator('input[type=password]').fill(password);
  await click('Create Account');
  await page.getByLabel('One-time recovery code').waitFor();
  await click('Continue');
  await page.locator('.welcome-inbox').waitFor();
  account = true;
  assert.equal(await page.locator('.pinned,.arcade-banner').count(), 0);
  await click('Phone');
  assert.equal(await page.getByText('Voicemail').count(), 0);
  await click('Profile');
  await click('Settings');
  await page.getByPlaceholder('Search settings').waitFor();
  await page.waitForTimeout(560);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: '../activity.png' });
  await click('Privacy');
  await page.getByRole('switch', { name: 'Read receipts' }).click();
  await click('Back');
  await page.getByPlaceholder('Search settings').fill('password');
  await click('Password and security');
  const next = randomUUID();
  await page.locator('[name=current]').fill(password);
  for (const n of ['next', 'confirm']) await page.locator('[name=' + n + ']').fill(next);
  await click('Change password');
  await page.getByText('Password updated', { exact: true }).waitFor();
  password = next;
  await page.reload();
  await click('Profile');
  await click('Settings');
  await click('Privacy');
  assert.equal(await page.getByRole('switch', { name: 'Read receipts' }).getAttribute('aria-checked'), 'false');
  await click('Back');
  await click('Log out');
  await page.locator('.landing').waitFor();
  assert.equal((await page.request.get('/api/history')).status(), 401);
  assert.deepEqual(errors, []);
  console.log('Responsive home, guest-free signup, settings search, privacy, password, logout and isolation passed.');
} finally {
  try {
    if (account) {
      const r = await post({ op: 'login', username, password });
      assert(r.ok());
      assert((await post({ op: 'deleteAccount', password, confirmation: 'DELETE' })).ok());
    }
  } finally {
    await browser.close();
  }
}
