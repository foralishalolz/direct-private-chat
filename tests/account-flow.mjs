import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Local tests only');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const baseURL = 'http://localhost:3000';
const p = await browser.newPage({ viewport: { width: 390, height: 844 }, baseURL, hasTouch: true });
p.setDefaultTimeout(10000);
const username = 'qa_' + randomUUID().slice(0, 8),
  password = randomUUID(),
  replacement = randomUUID();
const email = username + '@example.invalid';
const button = (name) => p.getByRole('button', { name, exact: true }).last();
const click = (name) => button(name).click();
const input = (name) => p.locator('input[name="' + name + '"]').last();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
try {
  await p.goto('/');
  await button('Use light theme').tap();
  assert.equal(await p.locator('.entry-surface').getAttribute('data-tone'), 'pearl');
  for (const n of ['Instants', 'Calls', 'Love Space', 'Games', 'Moments']) {
    await click(n);
    await p
      .locator('#feature-image img')
      .first()
      .evaluate((img) => img.decode());
    assert.equal(await button(n).getAttribute('aria-pressed'), 'true');
  }
  await click('Sign In');
  await p.waitForURL('**/login');
  await p.goBack();
  await p.getByRole('dialog').waitFor({ state: 'detached' });
  await p.goto('/signup');
  assert.equal(await p.locator('.entry-dialog input[placeholder]').count(), 0);
  await click('Create Account');
  await p.locator('#issue-name').waitFor();
  await input('name').fill('Account QA');
  await input('username').fill(username);
  await p.getByText('Available', { exact: true }).waitFor();
  await input('email').fill(email);
  await input('password').fill(password);
  await click('Show password');
  assert.equal(await input('password').getAttribute('type'), 'text');
  await click('Hide password');
  await p.getByText('Strong', { exact: true }).waitFor();
  await click('Create Account');
  const code = await p.getByLabel('One-time recovery code').inputValue();
  assert(code.length === 39);
  await click('Continue');
  await p.locator('.welcome-inbox').waitFor();
  await click('Profile');
  await click('Settings');
  await p.getByPlaceholder('Search settings').fill('password');
  await click('Password and security');
  await click('Account recovery');
  await input('current').waitFor();
  assert.equal(await input('email').inputValue(), email);
  await input('current').fill(password);
  await click('Save & replace recovery code');
  const next = await p.getByLabel('One-time recovery code').inputValue();
  assert(next !== code);
  await p.context().clearCookies();
  await p.goto('/forgot-password');
  await input('username').fill(email);
  await input('code').fill(next);
  await input('password').fill(replacement);
  await click('Reset password');
  assert.notEqual(await p.getByLabel('One-time recovery code').inputValue(), next);
  await click('Sign In');
  await p.waitForURL('**/login');
  await input('username').fill(username);
  await input('password').fill(replacement);
  await click('Sign In');
  await button('Notifications').waitFor();
  assert.deepEqual(errors, []);
  const cleanup = await p.request.post('/api/session', {
    data: { op: 'deleteAccount', password: replacement, confirmation: 'DELETE' },
  });
  assert(cleanup.ok());
  console.log('Theme, feature gallery, history, signup, visibility, availability, rotation and reset passed.');
} finally {
  await browser.close();
  await pool.query('delete from bkcho.accounts where username=$1', [username]);
  await pool.end();
}
