import { chromium } from 'playwright';
import assert from 'node:assert/strict';

// Browser-level delivery test. No public push provider or real device subscription is used here.
const target = new URL(process.env.TEST_URL || 'http://localhost:3000');
if (!['127.0.0.1', 'localhost'].includes(target.hostname)) throw new Error('Use a local test deployment.');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const ctx = await browser.newContext({ permissions: ['notifications'] });
  const page = await ctx.newPage();
  await page.goto(target.href, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => navigator.serviceWorker.register('/sw.js').then(() => true));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 12000 });
  const dev = await ctx.newCDPSession(page);
  let registration;
  dev.on('ServiceWorker.workerRegistrationUpdated', (e) => {
    registration = e.registrations.find((x) => x.scopeURL === target.href)?.registrationId || registration;
  });
  await dev.send('ServiceWorker.enable');
  for (let i = 0; i < 16 && !registration; i++) await page.waitForTimeout(120);
  assert.ok(registration, 'service worker is active');
  for (const [kind, body] of [
    ['message', 'new message'],
    ['turn', 'live game'],
    ['ring', 'voice call'],
  ]) {
    await dev.send('ServiceWorker.deliverPushMessage', {
      origin: target.origin,
      registrationId: registration,
      data: JSON.stringify({ kind, category: kind, at: Date.now() }),
    });
    await page.waitForFunction(
      async (word) => {
        const notices = await (await navigator.serviceWorker.ready).getNotifications();
        return notices.some((n) => n.title === 'bitchat' && n.body.includes(word));
      },
      body,
      { timeout: 6500 },
    );
  }
  console.log('Web Push: worker activated and displayed message, game and call notifications in Chromium.');
} finally {
  await browser.close();
}
