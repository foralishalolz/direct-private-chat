import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const baseURL = process.env.TEST_URL || 'http://localhost:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname)) throw Error('Use a disposable local deployment.');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const viewport = { width: 580, height: 630 };
const page = await browser.newPage({ baseURL, viewport });
page.setDefaultTimeout(8000);
const username = 'qa_' + randomUUID().slice(0, 8);
const password = '✨ a&+' + randomUUID();
const button = (name) => page.getByRole('button', { name, exact: true }).last();
const session = async (data) => (await page.request.post('/api/session', { data })).json();
const fill = async (value) => {
  await page.getByPlaceholder('@username').fill('@' + username.toUpperCase());
  await page.locator('[name="password"]').fill(value);
};
const navigations = [];
page.on('request', (req) => {
  if (req.isNavigationRequest()) navigations.push(req.url());
});
let created = false;
try {
  // Block all bundles. The HTML controls must open, switch, close and submit on their own.
  await page.route('**/*.js*', (route) => route.abort());
  await page.goto('/');
  await button('Sign In').click();
  await page.getByPlaceholder('@username').waitFor();
  await fill(password);
  await button('Create an account').click();
  await page.getByPlaceholder('Your name').waitFor();
  await button('Close').click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await button('Create Account').click();
  await page.getByPlaceholder('Your name').fill('Entry test');
  await fill(password);
  await button('Create Account').click();
  await page.locator('.welcome-inbox').waitFor();
  created = true;
  const id = (await session({ op: 'check' })).owner;
  assert(id);
  await session({ op: 'logout' });

  await page.goto('/?auth=login');
  await fill('wrong');
  await button('Sign In').click();
  await page.getByRole('alert').filter({ hasText: 'Check your username' }).waitFor();
  assert.equal((await session({ op: 'check' })).owner, null);
  await fill(password);
  await button('Sign In').click();
  await page.getByRole('button', { name: 'Notifications', exact: true }).waitFor();
  assert.equal((await session({ op: 'check' })).owner, id);
  assert(navigations.every((url) => !/username|password|qa_|wrong|name=/.test(url)));
  for (const bad of [
    { 'sec-fetch-site': 'cross-site', origin: 'https://invalid.example' },
    { 'sec-fetch-site': 'same-origin', origin: 'https://invalid.example' },
    { origin: 'null' },
  ]) {
    const res = await page.request.post('/api/enter', { form: { op: 'login' }, headers: bad });
    assert.equal(res.status(), 403);
  }
  assert.equal((await page.request.post('/api/enter', { data: { op: 'logout' } })).status(), 400);
  assert.equal((await session({ op: 'check' })).owner, id);

  // Simulate a click with scripts still pending, then let the login form hydrate mid-entry.
  const slow = await browser.newPage({ baseURL, viewport });
  slow.setDefaultTimeout(8000);
  let resume;
  const delay = new Promise((done) => {
    resume = done;
  });
  await slow.route('**/*.js*', async (route) => {
    await delay;
    await route.continue().catch(() => {});
  });
  await slow.goto('/', { waitUntil: 'commit' });
  await slow.getByRole('button', { name: 'Sign In' }).click({ noWaitAfter: true });
  await slow.getByPlaceholder('@username').fill(username);
  resume();
  await slow.waitForLoadState('load');
  await slow.waitForFunction(() => document.documentElement.querySelector('.stage')?.style.height);
  assert.equal(await slow.getByPlaceholder('@username').inputValue(), username);
  await slow.keyboard.press('Escape');
  await slow.getByRole('dialog').waitFor({ state: 'detached' });
  await slow.getByRole('button', { name: 'Create Account' }).click();
  await slow.getByPlaceholder('Your name').waitFor();
  await slow.close();
  console.log(
    'Welcome actions, native registration and login, rejected credentials, cross-site guards and late loading passed.',
  );
} finally {
  try {
    if (created) await session({ op: 'deleteAccount', password, confirmation: 'DELETE' });
  } finally {
    await browser.close();
  }
}
