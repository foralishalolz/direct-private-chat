import { request, chromium } from 'playwright';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only for local disposable data');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const baseURL = 'http://localhost:3000';
const users = [],
  pass = randomUUID();
const post = async (c, path, data, status = 200, headers = {}) => {
  const r = await c.post('/api/' + path, { data, headers });
  assert.equal(
    r.status(),
    status,
    path + ' ' + (data.op || '') + ' ' + r.status() + ' ' + (r.ok() ? '' : (await r.text()).slice(0, 160)),
  );
  return r.json();
};
async function create(name) {
  const c = await request.newContext({ baseURL });
  const profile = { name, username: 'qa_' + randomUUID().slice(0, 8), bio: '', pic: '' };
  const boot = await post(c, 'session', { op: 'register', profile, password: pass });
  users.push({ c, id: boot.user.id, boot });
  return users.at(-1);
}
const get = async (c, path = 'sync') => {
  const r = await c.get('/api/' + path);
  assert(r.ok(), path + ' ' + r.status());
  return r.json();
};
const message = (u, v, text, code = 200) =>
  post(
    u.c,
    'sync',
    {
      op: 'room',
      peer: v.id,
      action: { op: 'send', message: { id: randomUUID(), by: u.id, at: Date.now(), text } },
    },
    code,
  );
let browser;
let web, other;
const errors = [];
async function shot(p, n) {
  if (!process.env.SCREENSHOTS) return;
  await p.waitForTimeout(470);
  await p.screenshot({ path: '../' + n + '.png' });
}
try {
  const a = await create('Alex'),
    b = await create('Luna Shah'),
    c = await create('Max Miller');
  const send = (u, v, action, status = 200) => post(u.c, 'sync', { op: 'room', peer: v.id, action }, status);
  await message(b, a, 'Have you got a minute?');
  await message(a, b, 'For you? Always 💜');
  await message(b, a, 'How about a movie on Friday night? I can get the tickets.');
  await message(a, b, 'I’ll bring the popcorn!');
  await message(a, c, 'How are you?');
  await message(c, a, 'See you soon');
  await send(c, a, { op: 'appearance', look: { theme: 'Chalkboard' } }, 403);
  await send(a, b, {
    op: 'send',
    message: { id: randomUUID(), at: Date.now(), by: a.id, kind: 'request', text: 'Love Space' },
  });
  await send(b, a, { op: 'couple', on: true });
  await post(a.c, 'session', {
    op: 'save',
    owner: a.id,
    desk: { ...a.boot.desk, prefs: { [b.id]: { pin: 1 } } },
  });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = async (u, w, h) => {
    const p = await browser.newPage({
      viewport: { width: w, height: h },
      baseURL,
      storageState: await u.c.storageState(),
    });
    p.setDefaultTimeout(6100);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url().split('?')[0] + ' ' + r.status());
    });
    await p.goto('/');
    return p;
  };
  web = await page(a, 1350, 814);
  other = await page(b, 390, 840);
  const click = (p, name) => p.getByRole('button', { name, exact: true }).last().click();
  await shot(web, 'plainDesktop');
  const solid = async (locator) => {
    await locator.waitFor();
    assert(
      await locator.evaluate((el) => {
        const css = getComputedStyle(el);
        const probe = document.createElement('span');
        probe.style.backgroundColor = 'var(--bg)';
        el.appendChild(probe);
        const same = css.backgroundImage === 'none' && css.backgroundColor === getComputedStyle(probe).backgroundColor;
        probe.remove();
        return same;
      }),
    );
  };
  await solid(web.locator('.desktop-start'));
  const guest = await browser.newPage({ baseURL, viewport: { width: 390, height: 840 } });
  await guest.goto('/');
  await guest.getByRole('navigation', { name: 'Feature previews' }).waitFor();
  assert.equal(await guest.locator('.entry-surface').getAttribute('data-tone'), 'night');
  await shot(guest, 'plainLanding');
  await click(guest, 'Sign In');
  await guest.locator('.identity-sheet .sheet').waitFor();
  assert.equal(await guest.locator('.identity-sheet input[type="password"]').count(), 1);
  await shot(guest, 'plainLogin');
  await guest.close();
  assert.equal(a.boot.desk.dark, true);
  assert.equal(await web.locator('.find-cta,.welcome-inbox').count(), 0);
  assert.equal(await other.locator('.find-cta,.welcome-inbox').count(), 0);
  assert.equal(await other.locator('.toolbar .compose').count(), 0);
  await other.getByPlaceholder('Search chats and people').fill('Alex');
  await other.locator('.convo-inner').first().waitFor();
  await other.getByPlaceholder('Search chats and people').fill('');
  await shot(other, 'iosInbox');
  await web.locator('.pinned').first().click();
  await other.locator('.convo-inner').first().click();
  await web.locator('.glass-title').waitFor();
  await shot(web, 'glassDesktop');
  await shot(other, 'glassMobile');
  await other.locator('.chat.scene-16').waitFor();
  await solid(other.locator('.chat.scene-16 .wallpaper'));
  await solid(web.locator('.chat.scene-16 .wallpaper'));
  assert.equal(
    await other
      .locator('.mine.msg-bubble')
      .first()
      .evaluate((e) => getComputedStyle(e).backgroundImage.includes('linear-gradient')),
    true,
  );
  assert(
    await other
      .locator('.header-pic')
      .evaluate((e) => Math.abs(e.getBoundingClientRect().x + e.clientWidth / 2 - innerWidth / 2) < 2),
  );
  const lastLine = await other.locator('.letter-line').last().boundingBox();
  await other.mouse.move(lastLine.x + 170, lastLine.y + 12);
  await other.mouse.down();
  await other.mouse.move(lastLine.x + 94, lastLine.y + 12, { steps: 3 });
  await other.locator('.swipe-time').waitFor();
  await other.mouse.up();
  await other.locator('.swipe-time').waitFor({ state: 'hidden' });
  assert(await web.locator('.thread-stack').evaluate((el) => el.clientWidth > 740));
  await message(c, a, 'Lunch tomorrow?');
  await web.locator('.ios-alert').waitFor();
  await shot(web, 'glassAlert');
  await web.locator('.alert-x').click();
  await web.locator('.composer textarea').fill('See you on Friday');
  await web.getByRole('button', { name: 'Send', exact: true }).click({ delay: 570 });
  await shot(web, 'glassSend');
  await click(web, 'Send later');
  await click(web, 'In 1 hour');
  await shot(web, 'glassLater');
  await click(web, 'Schedule message');
  await web.waitForFunction(() => document.querySelector('.composer textarea')?.value === '');
  const [plan] = await get(a.c, 'plans');
  assert.equal(plan.body, 'See you on Friday');
  assert(plan.due > Date.now() + 3450000);
  assert(!(await get(b.c)).live.rooms[a.id].letters.some((m) => m.text === plan.body));
  await click(web, 'Add');
  await click(web, 'Chat options');
  await click(web, 'Chat theme & wallpaper');
  await web.getByRole('dialog').getByRole('button', { name: 'Back', exact: true }).click();
  await web.getByRole('dialog', { name: 'Chat options' }).waitFor();
  await click(web, 'Chat theme & wallpaper');
  await click(web, 'Love Letters');
  await shot(web, 'glassPreview');
  await web.getByRole('switch', { name: 'Share theme' }).click();
  await click(web, 'Apply for both');
  await other.locator('.crystal.scene-10').waitFor();
  await shot(other, 'glassLove');
  await click(other, 'Add');
  await click(other, 'Chat options');
  await click(other, 'Chat theme & wallpaper');
  await click(other, 'Chalkboard');
  await shot(other, 'glassPicker');
  await click(other, 'Apply for both');
  await web.locator('.crystal.scene-8').waitFor();
  await shot(other, 'glassMath');
  await click(other, 'Add');
  await click(other, 'Chat options');
  await shot(other, 'iosMenu');
  await click(other, 'Chat theme & wallpaper');
  assert.equal(await other.getByRole('button', { name: 'iOS Classic', exact: true }).count(), 0);
  await click(other, 'Plain');
  await solid(other.locator('.look-preview .wallpaper'));
  await click(other, 'Apply for both');
  await web.locator('.crystal.scene-16').waitFor();
  await other.locator('.crystal.scene-16').waitFor();
  await shot(other, 'iosChat');
  await click(other, 'Back');
  await click(other, 'Profile');
  await click(other, 'Settings');
  await other.getByRole('switch', { name: 'Dark mode', exact: true }).click();
  await click(other.getByRole('dialog').last(), 'Back');
  await other.locator('.activity-settings').waitFor({ state: 'hidden' });
  await other.locator('.stage:not(.dark)').waitFor();
  await shot(other, 'iosLightProfile');
  await other.reload();
  await other.locator('.stage:not(.dark)').waitFor();
  await click(other, 'Profile');
  await click(other, 'Settings');
  await other.getByRole('switch', { name: 'Dark mode', exact: true }).click();
  await click(other.getByRole('dialog').last(), 'Back');
  await other.locator('.activity-settings').waitFor({ state: 'hidden' });
  await other.locator('.stage.dark').waitFor();
  await shot(other, 'iosDarkProfile');
  await click(other, 'Messages');
  await other.locator('.convo-inner').first().click();
  await shot(other, 'iosDarkChat');
  await other.reload();
  await other.locator('.stage.dark').waitFor();
  await other.locator('.convo-inner').first().click();
  await other.locator('.crystal.scene-16').waitFor();
  await other.setViewportSize({ width: 667, height: 320 });
  await shot(other, 'iosCompact');
  if (await web.getByRole('button', { name: 'Show conversations', exact: true }).count())
    await click(web, 'Show conversations');
  await web.locator('.convo-inner').first().click();
  await web.getByRole('button', { name: 'Contact Info' }).filter({ hasText: 'Max Miller' }).waitFor();
  for (const width of [320, 375, 430, 768, 900, 1080, 1920]) {
    await web.setViewportSize({ width, height: width === 320 ? 610 : 810 });
    await web.waitForTimeout(340);
    const fits = await web.evaluate(() =>
      ['.nav-back', '.header-pic', '.audio-icon', '.compose-input', '[aria-label="Add"]'].every((sel) => {
        const b = document.querySelector(sel)?.getBoundingClientRect();
        return b && b.left >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1;
      }),
    );
    assert(fits, 'Header and composer at ' + width);
    if ([320, 900].includes(width)) await shot(web, 'glass' + width);
  }
  assert.deepEqual(errors, []);
  console.log(
    'Plain, dark mode persistence, swipe for time, compose, desktop split view, pins, banners, scheduling, shared themes and responsive layouts passed.',
  );
} catch (e) {
  if (web) await shot(web, 'glassFail');
  console.log(errors);
  throw e;
} finally {
  if (browser) await browser.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await c.dispose();
  }
  await pool.end();
}
