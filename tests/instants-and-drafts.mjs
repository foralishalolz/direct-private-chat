import { chromium, request } from 'playwright';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only use disposable local data');
const baseURL = 'http://localhost:3000';
const users = [];
const password = randomUUID();
const errors = [];
const post = async (c, path, data) => {
  const res = await c.post('/api/' + path, { data });
  assert(res.ok(), path + ' ' + res.status());
  return res.json();
};
async function create(name) {
  const c = await request.newContext({ baseURL });
  const { user } = await post(c, 'session', {
    op: 'register',
    password,
    profile: {
      name,
      username: 'qa_' + randomUUID().slice(0, 8),
      pic: '',
      bio: '',
    },
  });
  users.push({ c, id: user.id });
  return users.at(-1);
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).last().click();
const field = (p) => p.locator('.composer textarea');
const open = async (p) => {
  await p.locator('.convo-inner').first().click();
  await field(p).waitFor();
};
const peek = async (p) => {
  await p.locator('.convo-inner').first().click({ button: 'right' });
  await p.locator('.quick-preview').waitFor();
};
async function shot(p, label) {
  if (!process.env.SCREENSHOTS) return;
  await p.waitForTimeout(400);
  await p.screenshot({ path: '../instant-' + label + '.png' });
}
let browser, p;
try {
  const a = await create('River');
  const b = await create('June');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  await post(b.c, 'sync', {
    op: 'room',
    peer: a.id,
    action: {
      op: 'send',
      message: {
        by: b.id,
        at: Date.now(),
        id: randomUUID(),
        text: 'Say hello',
      },
    },
  });
  const room = async () => (await (await a.c.get('/api/sync')).json()).live.rooms[b.id];
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  async function page(user, width) {
    const tab = await browser.newPage({
      baseURL,
      viewport: { width, height: 844 },
      storageState: await user.c.storageState(),
      serviceWorkers: 'block',
    });
    tab.setDefaultTimeout(12000);
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto('/');
    return tab;
  }
  p = await page(a, 390);
  await open(p);
  const text = 'first line\nSecond 🌙  ';
  await field(p).fill(text);
  await p.locator('.chat-send .lucide-send').waitFor();
  assert(
    await p.locator('.chat-send').evaluate((n) => {
      const probe = document.createElement('span');
      n.append(probe);
      probe.style.background = 'var(--brand)';
      const same =
        getComputedStyle(n).backgroundImage === getComputedStyle(probe).backgroundImage &&
        getComputedStyle(n).backgroundImage !== 'none';
      probe.remove();
      return same;
    }),
  );
  await p.locator('.chat-send').click({ trial: true }); // Measure after the entrance animation.
  assert((await p.locator('.chat-send .lucide-send').boundingBox()).width >= 18);
  await shot(p, 'plane');
  await p.reload();
  await open(p);
  assert.equal(await field(p).inputValue(), text);
  assert(!JSON.stringify(await room()).includes('first line'));
  await field(p).fill('');
  await p.reload();
  await peek(p);
  await p.locator('.peek-letter').first().dblclick();
  const quick = p.getByLabel('Quick reply', { exact: true });
  await quick.fill('Still typing');
  await p.reload();
  await peek(p);
  assert.equal(await quick.inputValue(), 'Still typing');
  await click(p, 'Cancel reply');
  assert.equal(await quick.inputValue(), 'Still typing');
  assert.equal(await p.locator('.quick-quote').count(), 0);
  await p.locator('.peek-letter').first().dblclick();
  await p.locator('.peek-composer .lucide-send').waitFor();
  await shot(p, 'quick-plane');
  await click(p, 'Send quick reply');
  const status = p.locator('.peek-letter.own .peek-status').last();
  await status.filter({ hasText: /^Sent$/ }).waitFor();
  const r = await page(b, 1060);
  await status.filter({ hasText: 'Delivered' }).waitFor();
  await open(r);
  await status.filter({ hasText: 'Read' }).waitFor();
  assert.equal(await p.locator('.peek-letter time svg, .list-status svg').count(), 0);
  await shot(p, 'receipts');
  await click(p.locator('.quick-preview'), 'Close');
  await p.locator('.quick-preview').waitFor({ state: 'detached' });
  await open(p);
  assert.equal(await field(p).inputValue(), '');
  console.log('Direct draft, quick reply, refresh, cleared text and all three receipt labels passed.');

  await click(p, 'Live Mode');
  await click(p, 'Invite to Live Mode');
  await click(r, 'Join Live Mode');
  await p.locator('.live-mode[data-connected="true"]').waitFor();
  await field(p).fill('Before refresh');
  await r.locator('.live-preview').filter({ hasText: 'Before refresh' }).waitFor();
  await p.getByText('Draft shared', { exact: true }).waitFor();
  const longLiveDraft = 'A long live draft. '.repeat(20);
  await field(p).fill(longLiveDraft);
  await r.locator('.live-preview').filter({ hasText: 'A long live draft.' }).waitFor();
  await r.locator('.live-inline[data-editing="true"]').waitFor();
  await click(r, 'Expand live draft');
  assert.equal(await r.locator('.live-inline').getAttribute('data-expanded'), 'true');
  assert.equal(await r.locator('.live-preview').textContent(), longLiveDraft);
  await click(r, 'Collapse live draft');
  assert.equal(await r.locator('.live-inline').getAttribute('data-expanded'), 'false');
  await r.locator('.live-inline[data-editing="false"]').waitFor();
  await field(p).fill('Before refresh');
  await r.locator('.live-preview').filter({ hasText: 'Before refresh' }).waitFor();
  await p.reload();
  await open(p);
  await p.locator('.live-mode[data-connected="true"]').waitFor();
  assert.equal(await field(p).inputValue(), 'Before refresh');
  await field(p).fill('Private revision');
  await p.waitForTimeout(900);
  assert.equal(await r.locator('.live-preview').textContent(), '');
  await click(p, 'Share current draft');
  await r.locator('.live-preview').filter({ hasText: 'Private revision' }).waitFor();
  await click(p, 'Send');
  await p.locator('.receipt').last().filter({ hasText: 'Read' }).waitFor();
  await r.locator('.live-inline.writing').waitFor({ state: 'hidden' });
  await click(p, 'End Live Mode');
  await p.locator('.live-mode').waitFor({ state: 'hidden' });
  await p.reload();
  await open(p);
  assert.equal(await field(p).inputValue(), '');
  console.log('Live Mode restored private after reload, explicit sharing and cleanup after send passed.');

  await click(p, 'Open Instants');
  const camera = p.locator('.instant-view video');
  await camera.waitFor();
  await click(p, 'Switch camera');
  await p.locator('video.mirror-camera').waitFor();
  const automatic = p.getByRole('button', { name: 'Automatic second photo' });
  if ((await automatic.getAttribute('aria-pressed')) === 'false') await automatic.click();
  await shot(p, 'duo');
  // The camera and every essential control stay accessible at compact and desktop sizes.
  for (const [width, height] of [
    [320, 568],
    [667, 320],
    [1100, 760],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(180);
    for (const selector of [
      '.instant-view',
      '.instant-buttons .shutter',
      '.instant-modes',
      '.instant-sheet .sheet-x',
    ]) {
      const b = await p.locator(selector).boundingBox();
      assert(
        b &&
          b.width > 0 &&
          b.height > 0 &&
          b.x >= -1 &&
          b.y >= -1 &&
          b.x + b.width <= width + 1 &&
          b.y + b.height <= height + 1,
        selector + ' at ' + width + 'x' + height,
      );
    }
    const view = await p.locator('.instant-view').boundingBox();
    const controls = await p.locator('.instant-controls').boundingBox();
    assert(view.y + view.height <= controls.y + 1 || view.x + view.width <= controls.x + 1);
    await shot(p, 'layout-' + width);
  }
  const before = await camera.boundingBox();
  await click(p, 'Screen light');
  await p.locator('.lit-camera .light-ring').waitFor();
  await shot(p, 'light');
  const after = await camera.boundingBox();
  assert(after.width < before.width * 0.56);
  assert(Math.abs(before.width / before.height - after.width / after.height) < 0.01);
  await click(p, 'Fill');
  assert(Math.abs(before.width - (await camera.boundingBox()).width) < 1);
  await click(p, 'Max');
  await click(p, 'Warm');
  assert.equal(
    await p.locator('.instant-sheet .sheet.large').evaluate((n) => getComputedStyle(n).backgroundColor),
    'rgb(255, 222, 176)',
  );
  await shot(p, 'warm');
  await click(p, 'White');
  assert.equal(
    await p.locator('.instant-sheet .sheet.large').evaluate((n) => getComputedStyle(n).backgroundColor),
    'rgb(255, 255, 255)',
  );
  await click(p, 'Take first photo');
  await p.locator('.light-ring.exposure').waitFor();
  assert.equal(
    await p.locator('.light-exposure').evaluate((n) => getComputedStyle(n, '::after').backgroundColor),
    'rgb(255, 255, 255)',
  );
  if (process.env.SCREENSHOTS) await p.screenshot({ path: '../instant-full-white.png' });
  await p.locator('.instant-inset').waitFor();
  await shot(p, 'second');
  const preview = p.getByAltText('Instant preview');
  await preview.waitFor();
  assert.equal(await p.locator('.light-ring').count(), 0);
  assert.equal(await p.locator('.instant-view .instant-arrange').count(), 0);
  assert.equal(await p.locator('.instant-review .instant-arrange').count(), 1);
  assert(await preview.evaluate((el) => el.complete && el.naturalWidth > 0));
  const old = await preview.getAttribute('src');
  await click(p, 'Move inset');
  await p.waitForFunction((url) => document.querySelector('[alt="Instant preview"]')?.src !== url, old);
  await click(p, 'Swap photos');
  await shot(p, 'review');
  assert(!(await room()).letters.some((m) => m.onceType === 'instantPhoto'));
  await click(p, 'Retake');
  await p.locator('.instant-view video').waitFor();
  await click(p, 'Photo');
  await p.locator('.lit-camera .light-ring').waitFor();
  // A dim, known video frame makes it possible to verify actual JPEG pixels.
  await camera.evaluate(async (el) => {
    const source = document.createElement('canvas');
    source.width = 320;
    source.height = 480;
    const ctx = source.getContext('2d');
    ctx.fillStyle = 'rgb(20, 20, 20)';
    ctx.fillRect(0, 0, source.width, source.height);
    el.srcObject = source.captureStream(10);
    await el.play();
  });
  await click(p, 'Warm');
  await click(p, 'Take photo');
  await p.locator('.light-exposure').waitFor();
  assert.equal(
    await p.locator('.light-exposure').evaluate((n) => getComputedStyle(n, '::after').backgroundColor),
    'rgb(255, 222, 176)',
  );
  await preview.waitFor();
  const pixel = await preview.evaluate(async (img) => {
    await img.decode();
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(img, 0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data];
  });
  assert(
    pixel[0] > pixel[1] && pixel[1] > 90 && pixel[1] > pixel[2] && pixel[0] < 145,
    'Expected brighter shadows without a baked-in flash, got ' + pixel,
  );
  await click(p, 'Send Instant');
  await p.locator('.instant-sheet').waitFor({ state: 'detached' });
  await field(r).fill('Keep this separate');
  await r.locator('.once-photo:enabled').last().click();
  await click(r, 'Reply with selfie');
  await r.locator('video.mirror-camera').waitFor();
  await click(r, 'Take photo');
  await click(r, 'Send Instant');
  await r.locator('.instant-sheet').waitFor({ state: 'detached' });
  await p.locator('.letter.received .once-photo:enabled').last().waitFor();
  const [original, reaction] = (await room()).letters.slice(-2);
  assert.equal(original.opened, true);
  assert.equal(reaction.reply, original.id);
  assert.equal(reaction.onceType, 'instantPhoto');
  assert.equal(await field(r).inputValue(), 'Keep this separate');
  console.log('View-once selfie reply linked to the original, separate draft preserved.');
  // An unavailable original must not hide an unsent reply on reload.
  await p.evaluate(
    ({ owner, peer, id }) => {
      sessionStorage.setItem(
        'bc-composer-v1:' + owner + ':' + peer + ':quick',
        JSON.stringify({ text: 'Unfinished reply', reply: id }),
      );
    },
    { owner: a.id, peer: b.id, id: randomUUID() },
  );
  await p.reload();
  await peek(p);
  assert.equal(await quick.inputValue(), 'Unfinished reply');
  await click(p, 'Send quick reply');
  await p
    .locator('.peek-letter.own')
    .filter({ hasText: 'Unfinished reply' })
    .locator('.peek-status')
    .filter({ hasText: /Sent|Delivered|Read/ })
    .waitFor();
  assert.equal((await room()).letters.at(-1).reply, undefined);
  assert.deepEqual(errors, []);
  console.log('Selfie light, stable crop, automatic Duo, inset movement, swap, retake and no automatic upload passed.');
} catch (error) {
  if (p) await shot(p, 'failure').catch(() => {});
  throw error;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', {
      op: 'deleteAccount',
      password,
      confirmation: 'DELETE',
    });
    await c.dispose();
  }
}
