import { chromium } from 'playwright';
import assert from 'node:assert/strict';

// No public push service, production account or real device subscription.
const target = new URL(process.env.TEST_URL || 'http://localhost:3000');
if (!['127.0.0.1', 'localhost'].includes(target.hostname)) throw Error('Use a local test deployment.');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const ctx = await browser.newContext({ permissions: ['notifications'] });
  const page = await ctx.newPage();
  await page.goto(target.href, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => navigator.serviceWorker.register('/sw.js').then(() => true));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 12000 });
  const worker = ctx.serviceWorkers()[0];
  const native = await worker.evaluate(() => Notification.permission === 'granted');
  if (!native) {
    if (process.env.MOCK_NOTIFICATION_CENTER !== '1')
      throw Error(
        'Notification permission denied by test browser. Use MOCK_NOTIFICATION_CENTER=1 to test worker logic with a simulated notification center.',
      );
    console.log('Using simulated notification center on a headless build without desktop notifications.');
    await worker.evaluate(() => {
      const tray = new Map();
      self.registration.getNotifications = async ({ tag } = {}) =>
        tag ? [tray.get(tag)].filter(Boolean) : [...tray.values()];
      self.registration.showNotification = async (title, opts) => {
        if (opts.silent && opts.vibrate) throw TypeError('silent alerts cannot vibrate');
        tray.set(opts.tag, { ...opts, title });
      };
    });
  }
  const dev = await ctx.newCDPSession(page);
  let registrationId;
  dev.on('ServiceWorker.workerRegistrationUpdated', (e) => {
    registrationId = e.registrations.find((x) => x.scopeURL === target.href)?.registrationId || registrationId;
  });
  await dev.send('ServiceWorker.enable');
  for (let i = 0; i < 20 && !registrationId; i++) await page.waitForTimeout(120);
  assert.ok(registrationId, 'service worker active');
  const send = (kind, fields = {}) =>
    dev.send('ServiceWorker.deliverPushMessage', {
      origin: target.origin,
      registrationId,
      data: JSON.stringify({ kind, category: kind, at: Date.now(), ...fields }),
    });
  const notices = () =>
    worker.evaluate(async () =>
      (await self.registration.getNotifications()).map((n) => ({
        body: n.body,
        title: n.title,
        data: n.data,
        silent: n.silent,
        attention: n.requireInteraction,
        tag: n.tag,
      })),
    );
  async function shown(text) {
    for (let i = 0; i < 50; i++) {
      const n = (await notices()).find((n) => n.body.includes(text));
      if (n) return n;
      await page.waitForTimeout(100);
    }
    assert.fail('Missing notification: ' + text);
  }
  for (const [kind, body] of [
    ['message', 'new message'],
    ['turn', 'live game'],
    ['ring', 'voice call'],
  ]) {
    await send(kind);
    assert.equal((await shown(body)).title, 'bitchat');
  }
  // Remove all app windows. The worker must deliver without a running React client.
  await page.goto('about:blank');
  assert.equal(await worker.evaluate(async () => (await self.clients.matchAll({ type: 'window' })).length), 0);
  const account = crypto.randomUUID(),
    from = crypto.randomUUID();
  const incoming = { account, from, call: crypto.randomUUID(), category: 'Calls', title: 'Mia' };
  await send('message', {
    account,
    from,
    category: 'Messages',
    title: 'Mia',
    body: 'Want to grab lunch?',
    silent: true,
    messageId: crypto.randomUUID(),
  });
  const note = await shown('grab lunch');
  assert.equal(note.title, 'Mia');
  assert.equal(note.silent, true);
  await send('ring', incoming);
  await page.waitForTimeout(400);
  const ring = (await notices()).find((n) => n.data?.call === incoming.call);
  assert(ring?.attention);
  await send('missed', incoming);
  assert.equal((await shown('Missed voice call')).tag, ring.tag);
  await send('ring', { ...incoming, at: Date.now() - 1000 });
  await page.waitForTimeout(350);
  assert(!(await notices()).some((n) => n.data?.call === incoming.call));
  await send('ring', { ...incoming, call: crypto.randomUUID(), at: Date.now() - 40000 });
  const expired = await shown('Voice call ended');
  assert(!expired.attention && expired.silent);
  console.log('Closed app, detailed and silent messages, incoming, missed, late calls and legacy alerts passed.');
} finally {
  await browser.close();
}
