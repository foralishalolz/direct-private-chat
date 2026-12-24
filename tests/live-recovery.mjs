import { request, chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only disposable local data');
const baseURL = 'http://localhost:3000',
  password = randomUUID(),
  users = [],
  errors = [];
const post = async (c, path, data) => {
  const r = await c.post('/api/' + path, { data });
  assert(r.ok(), path + ' ' + r.status());
  return r.json();
};
async function account(name) {
  const c = await request.newContext({ baseURL });
  const { user, desk } = await post(c, 'session', {
    op: 'register',
    password,
    profile: {
      name,
      username: 'qa_' + randomUUID().slice(0, 8),
      bio: '',
      pic: '',
    },
  });
  const result = { c, id: user.id, desk };
  users.push(result);
  return result;
}
const room = async (a, b) => (await (await a.c.get('/api/sync')).json()).live.rooms[b.id];
const btn = (p, name) => p.getByRole('button', { name, exact: true }).last();
const open = async (p) => {
  await p.locator('.convo-inner').first().click();
  await p.locator('.composer textarea').waitFor();
};
const draft = (p) => p.locator('.composer textarea');
const preview = (p, value) => p.locator('.live-preview').filter({ hasText: value }).waitFor({ timeout: 20000 });
let browser, p, r;
try {
  const a = await account('River'),
    b = await account('June');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  await post(a.c, 'sync', {
    op: 'room',
    peer: b.id,
    action: {
      op: 'send',
      message: { id: randomUUID(), by: a.id, at: Date.now(), text: 'Hello' },
    },
  });
  await post(b.c, 'sync', {
    op: 'room',
    peer: a.id,
    action: { op: 'send', message: { id: randomUUID(), by: b.id, at: Date.now(), text: 'Hello back' } },
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  async function page(user, width) {
    const p = await browser.newPage({
      baseURL,
      viewport: { width, height: 840 },
      hasTouch: width < 800,
      storageState: await user.c.storageState(),
      serviceWorkers: 'block',
    });
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log('UI error', e.message);
    });
    await p.goto('/');
    await open(p);
    return p;
  }
  p = await page(a, 1360);
  r = await page(b, 390);
  await btn(p, 'Live Mode').click();
  await btn(p, 'Invite to Live Mode').click();
  await btn(r, 'Join Live Mode').click();
  await p.locator('.live-mode.live').waitFor();
  let drops = 2,
    transmissions = 0;
  await p.route('**/api/live', async (route) => {
    const body = route.request().method() === 'POST' ? route.request().postDataJSON() : null;
    if (body?.kind === 'data') {
      transmissions++;
      assert(!body.payload.includes('recovered'));
      if (drops > 0) {
        drops--;
        return route.abort('failed');
      }
    }
    return route.continue();
  });
  // Change text during key exchange and then lose two POSTs. The final value must arrive without retyping.
  await draft(p).fill('start');
  for (let i = 0; i < 25; i++) await draft(p).fill('rapid edit ' + i);
  await draft(p).fill('recovered exact draft');
  await preview(r, 'recovered exact draft');
  assert.equal(drops, 0);
  const long = '🌸👋'.repeat(1100) + ' END';
  await draft(p).fill(long);
  await preview(r, 'END');
  assert.equal(await r.locator('.live-preview').textContent(), long);
  await draft(p).fill('shorter');
  await preview(r, 'shorter');
  assert.equal(await r.locator('.live-preview').textContent(), 'shorter');
  await draft(p).fill('');
  await r.locator('.live-inline.writing').waitFor({ state: 'hidden' });
  console.log(
    'Dropped two requests, rapid replacement, multi-part Unicode, deletion and empty snapshot passed:',
    transmissions,
    'packets',
  );
  await r.context().setOffline(true);
  await r.waitForTimeout(950);
  await draft(r).fill('recovered after offline');
  await r.waitForTimeout(850);
  await r.context().setOffline(false);
  await preview(p, 'recovered after offline');
  await draft(r).fill('');
  await p.locator('.live-inline.writing').waitFor({ state: 'hidden' });
  await draft(p).fill('recovered after other browser reload');
  await preview(r, 'other browser reload');
  await r.reload();
  await open(r);
  await preview(r, 'other browser reload');
  await draft(p).fill('');
  await r.locator('.live-inline.writing').waitFor({ state: 'hidden' });
  await btn(p, 'Pause live sharing').click();
  await draft(p).fill('private while paused');
  await r.waitForTimeout(1000);
  assert.equal(await r.locator('.live-preview').filter({ hasText: 'private while paused' }).count(), 0);
  await btn(p, 'Resume live sharing').click();
  await p.getByText('Private draft', { exact: true }).waitFor();
  assert.equal(await r.locator('.live-preview').filter({ hasText: 'private while paused' }).count(), 0);
  await draft(p).fill('');
  await draft(p).fill('public again');
  await preview(r, 'public again');
  assert((await room(a, b)).consent.accepted);
  assert(!JSON.stringify(await room(a, b)).includes('public again'));
  await btn(r, 'Send hug').click();
  await p.locator('.live-spark').waitFor();
  console.log('Offline edits, peer refresh, retained consent, private pause/resume, ephemeral affection passed.');
  let receiptDrops = 2;
  await r.route('**/api/sync', (route) => {
    const body = route.request().method() === 'POST' ? route.request().postDataJSON() : null;
    if (body?.op === 'receipt' && receiptDrops > 0) {
      receiptDrops--;
      return route.abort('failed');
    }
    return route.continue();
  });
  const texts = Array.from({ length: 40 }, (_, i) => 'Live burst ' + String(i).padStart(2, '0'));
  for (const t of texts) {
    await draft(p).fill(t);
    await btn(p, 'Send').evaluate((n) => n.click());
  }
  await r
    .locator('.typed-text')
    .filter({ hasText: texts.at(-1) })
    .waitFor();
  await p.locator('.receipt').last().filter({ hasText: 'Read' }).waitFor({ timeout: 20000 });
  const saved = await room(a, b);
  assert.deepEqual(
    saved.letters.slice(-40).map((m) => m.text),
    texts,
  );
  assert.equal(saved.reads[b.id], saved.letters.at(-1).at);
  assert.equal(receiptDrops, 0);
  console.log(
    '40 messages while sharing: all ordered, exactly once, read receipt recovered after two dropped requests',
  );
  await btn(p, 'End Live Mode').click();
  await r.locator('.live-mode').waitFor({ state: 'hidden' });
  await btn(r, 'Contact Info').click();
  for (const action of ['Play together', 'Journal', 'Live notes']) await btn(r, action).waitFor();
  await btn(r, 'Journal').click();
  await r.getByRole('dialog').last().waitFor();
  if (process.env.SCREENSHOTS) await r.screenshot({ path: '../live247-journal.png' });
  await btn(p, 'Profile').click();
  await p.locator('.identity-glass').waitFor();
  for (const action of ['Play together', 'Journal', 'Light mode']) assert.equal(await btn(p, action).count(), 0);
  await btn(p, 'Settings').click();
  await p.getByText('Dark mode', { exact: true }).waitFor();
  const contacts = [b];
  for (const name of ['Luna', 'Ash', 'Aria', 'Sage']) {
    const other = await account(name);
    contacts.push(other);
    await post(a.c, 'sync', {
      op: 'room',
      peer: other.id,
      action: { op: 'send', message: { id: randomUUID(), by: a.id, at: Date.now(), text: 'Pinned hello' } },
    });
  }
  await post(a.c, 'session', {
    op: 'save',
    owner: a.id,
    desk: { ...a.desk, prefs: Object.fromEntries(contacts.map((person, i) => [person.id, { pin: i + 1 }])) },
  });
  await p.reload();
  const pins = p.locator('.pinned-grid .pinned');
  await pins.nth(4).waitFor();
  assert.equal(await pins.locator('.peek').filter({ hasText: 'Pinned hello' }).count(), 0);
  await post(b.c, 'sync', {
    op: 'room',
    peer: a.id,
    action: { op: 'send', message: { id: randomUUID(), by: b.id, at: Date.now(), text: 'Incoming preview' } },
  });
  await pins.locator('.peek').filter({ hasText: 'Incoming preview' }).waitFor();
  const hues = await pins
    .locator('.initials')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundImage));
  assert(new Set(hues).size >= 3);
  const shades = await pins
    .locator('.initials')
    .evaluateAll((els) => els.map((el) => +el.style.getPropertyValue('--h')));
  assert(shades.every((h) => h >= 250 && h <= 295));
  assert(hues.every((h) => h.includes('linear-gradient')));
  await pins.filter({ hasText: 'Incoming preview' }).click({ button: 'right' });
  await btn(p, 'Mark as Read').click();
  await pins.locator('.peek').filter({ hasText: 'Incoming preview' }).waitFor({ state: 'hidden' });
  await p.reload();
  await pins.nth(4).waitFor();
  assert.equal(await pins.locator('.peek:not(.dots)').count(), 0);
  await post(b.c, 'sync', {
    op: 'room',
    peer: a.id,
    action: { op: 'send', message: { id: randomUUID(), by: b.id, at: Date.now(), text: 'Next unread' } },
  });
  await pins.locator('.peek').filter({ hasText: 'Next unread' }).waitFor();
  await post(a.c, 'sync', {
    op: 'room',
    peer: b.id,
    action: { op: 'send', message: { id: randomUUID(), by: a.id, at: Date.now(), text: 'Private reply' } },
  });
  await pins.locator('.peek').filter({ hasText: 'Next unread' }).waitFor({ state: 'hidden' });
  assert.equal(await pins.locator('.peek:not(.dots)').count(), 0);
  assert.equal((await room(a, b)).letters.at(-1).text, 'Private reply');
  for (const width of [1360, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 840 });
    const rects = await pins.evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width };
      }),
    );
    assert.equal(rects[0].y, rects[1].y);
    assert.equal(rects[0].y, rects[2].y);
    assert(rects[3].y > rects[0].y);
    assert(Math.abs(rects[3].x - rects[0].x) < 1);
    assert.equal(await p.locator('.pinned-grid').evaluate((n) => n.scrollWidth <= n.clientWidth + 1), true);
    if (process.env.SCREENSHOTS) await p.screenshot({ path: '../live247-pins-' + width + '.png' });
  }
  console.log('5 pinned conversations: two rows, 3 columns, no horizontal scrolling on desktop/tablet/phone.');
  assert.deepEqual(errors, []);
  console.log('Contact activities and own profile settings verified at phone and desktop sizes.');
} catch (e) {
  if (p) await p.screenshot({ path: '../live247-fail-desktop.png' }).catch(() => {});
  if (r) await r.screenshot({ path: '../live247-fail-phone.png' }).catch(() => {});
  throw e;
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
