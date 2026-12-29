import { request, chromium } from 'playwright';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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
const errors = [];
let browser, p, r;
const btn = (page, name) => page.getByRole('button', { name, exact: true }).last();
const click = (page, name) => btn(page, name).click();
const dialog = (page) => page.getByRole('dialog').last();
const shot = async (page, name) => {
  if (!process.env.SCREENSHOTS || !page) return;
  await page.waitForTimeout(440);
  await page.screenshot({ path: '../creative' + name + '.png' });
};
const openChat = async (page) => {
  await page.locator('.convo-inner').first().click();
  await page.locator('.composer textarea').waitFor();
  await page.waitForTimeout(360);
};
async function page(u, width) {
  const page = await browser.newPage({
    baseURL,
    viewport: { width, height: 836 },
    permissions: ['camera', 'microphone'],
    hasTouch: true,
    storageState: await u.c.storageState(),
  });
  page.setDefaultTimeout(7000);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('page error', e.message);
  });
  await page.goto('/');
  return page;
}
const command = (a, b, action) => post(a.c, 'sync', { op: 'room', peer: b.id, action });
try {
  const a = await create('Maya Harper'),
    b = await create('Jordan Lane'),
    c = await create('Mira Kim');
  await message(a, b, 'Here for you');
  await message(b, a, 'Thanks!');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  const png = await readFile('public/app-192.png');
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader'],
  });
  p = await page(a, 390);
  await click(p, 'Profile');
  await click(p, 'Settings');
  await p.getByPlaceholder('Search settings').fill('password');
  await click(p, 'Password and security');
  await p.locator('[name=current]').fill('temporary-test');
  await click(p, 'Show current password');
  assert.equal(await p.locator('[name=current]').getAttribute('type'), 'text');
  await click(p, 'Hide current password');
  await shot(p, 'Password');
  await p.reload();
  await click(p, 'Profile');
  await click(p, 'Edit Profile');
  await p.locator('.profile-extensions').getByText('Banners', { exact: true }).click();
  await click(p, 'Image banner');
  await p.getByLabel('Upload banner image').setInputFiles({ name: 'example.png', mimeType: 'image/png', buffer: png });
  await p.locator('canvas.profile-cover').waitFor();
  await click(p, 'Save banner');
  await p.locator('.card-edit img').waitFor();
  await click(p, 'Music');
  const wav = Buffer.alloc(88200 + 44);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(22050, 24);
  wav.writeUInt32LE(44100, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  await p.getByLabel('Upload music').setInputFiles({ name: 'Starlight.wav', mimeType: 'audio/wav', buffer: wav });
  await p.locator('.card-form audio').waitFor();
  await click(p, 'Save music');
  await p.locator('.card-edit audio').waitFor({ state: 'attached' });
  await click(p, 'Play Starlight');
  await p.locator('.card-edit').getByRole('button', { name: 'Pause Starlight', exact: true }).waitFor();
  await click(p, 'Pause Starlight');
  await click(p, 'Edit Starlight');
  await click(p, 'Trim saved clip');
  await p.getByLabel('Clip length', { exact: true }).waitFor();
  await p.getByLabel('Clip length', { exact: true }).fill('1.1');
  await click(p, 'Save music');
  await p.locator('.card-edit').getByRole('button', { name: 'Play Starlight', exact: true }).waitFor();
  await click(p, 'Fill in the blank');
  await p.getByLabel('Your answer').fill('Night walks');
  await click(p, 'Save banner');
  await p.locator('.card-edit').nth(2).waitFor();
  await click(p, 'Social profile');
  await p.getByLabel('Username or link').fill('@test');
  await click(p, 'Save banner');
  await p.locator('.card-edit').nth(3).waitFor();
  await shot(p, 'Banners');
  const cards = (await post(a.c, 'session', { op: 'start' })).user.profileBanners;
  assert.equal(cards.length, 4);
  const cover = '/api/banners?owner=' + a.id + '&id=' + cards[0].asset;
  const audio = '/api/banners?owner=' + a.id + '&id=' + cards[1].asset;
  const policy = (mode) => post(a.c, 'session', { op: 'bannerPrivacy', mode });
  const check = async (user, yes) => {
    const profile = (await get(user.c, 'sync?q=' + a.boot.user.username)).people[0];
    assert.equal(profile.profileBanners?.length, yes ? 4 : undefined);
    assert.equal((await user.c.get(cover)).status(), yes ? 200 : 404);
    assert.equal((await user.c.get(audio, { headers: { range: 'bytes=0-30' } })).status(), yes ? 206 : 404);
  };
  await check(c, true);
  await p.locator('.banner-setting').click();
  await p.getByText('Only me', { exact: true }).click();
  await shot(p, 'Privacy');
  await click(p, 'Save privacy');
  await p.locator('.banner-setting').waitFor();
  await check(b, false);
  await post(c.c, 'session', { op: 'profileBanners', cards }, 403);
  await policy('contacts');
  await check(c, false);
  await check(b, true);
  await policy('partner');
  await check(b, false);
  await command(a, b, {
    op: 'send',
    message: { id: randomUUID(), by: a.id, at: Date.now(), kind: 'request', text: 'Match?' },
  });
  await command(b, a, { op: 'couple', on: true });
  await check(b, true);
  await check(c, false);
  await post(a.c, 'session', {
    op: 'save',
    owner: a.id,
    desk: { ...a.boot.desk, privateAccount: true, profileBanners: [], bannerMode: 'everyone' },
  });
  await policy('account');
  await check(b, true);
  await check(c, false);
  await policy('everyone');
  await check(c, true);
  console.log(
    'Passed banner uploads, music ranges, prompts, profiles, owner checks, privacy changes and alternate audiences.',
  );
  await p.reload();
  await p.locator('.profile.full').waitFor();
  await click(p, 'Messages');
  r = await page(b, 370);
  await openChat(p);
  await openChat(r);
  assert(!/XP|Level|points/i.test(await p.locator('.chat-header').innerText()));
  await shot(p, 'Chat');
  const letters = async () => (await get(b.c)).live.rooms[a.id].letters;
  const fresh = r.locator('.once-photo:enabled').last();
  await click(p, 'Open Instants');
  await click(p, 'Photo');
  await btn(p, 'Take photo').waitFor();
  await shot(p, 'Instant');
  await click(p, 'Take photo');
  await click(p, 'Send Instant');
  await fresh.waitFor({ timeout: 12000 });
  const image = (await letters()).at(-1);
  assert.equal(image.onceType, 'instantPhoto');
  assert.equal((await a.c.get(image.url)).status(), 403);
  assert.equal((await c.c.get(image.url)).status(), 404);
  await fresh.click();
  await r.locator('.single-content img').waitFor();
  await shot(r, 'Once');
  await click(dialog(r), 'Close');
  await r.locator('.single-content').waitFor({ state: 'detached' });
  assert(!(await b.c.get(image.url)).ok());
  await click(p, 'Open Instants');
  await click(p, 'Video');
  await click(p, 'Record video');
  await btn(p, 'Stop recording').waitFor();
  await p.waitForTimeout(1300);
  await click(p, 'Stop recording');
  await click(p, 'Send Instant');
  await fresh.waitFor({ timeout: 12000 });
  const video = (await letters()).at(-1);
  assert.equal(video.onceType, 'instantVideo');
  await fresh.click();
  await r.waitForFunction(() => document.querySelector('.single-content video')?.readyState >= 2);
  if (await btn(r, 'Play video').isVisible()) await click(r, 'Play video');
  await r.locator('.single-content').waitFor({ state: 'detached' });
  assert(!(await b.c.get(video.url)).ok());
  assert.equal(
    (
      await pool.query(
        'select sum(octet_length(bytes)) as remaining from bkcho.media where owner=$1 and mime like $2',
        [a.id, 'instant:%'],
      )
    ).rows[0].remaining,
    '0',
  );
  console.log(
    'Passed simulated camera photo and video, recipient playback, repeat denial, sender and third-party denial and immediate byte cleanup.',
  );
  await click(p, 'Add');
  await click(p, 'Photos');
  assert.equal(await p.getByText('Mandala').count(), 0);
  assert.equal(await p.getByText('Doodle or color a page').count(), 0);
  await p.locator('input[type=file]').first().setInputFiles('public/app-192.png');
  const art = p.locator('.lab-frame canvas').last();
  await art.waitFor();
  await p.waitForTimeout(400);
  await click(p, 'Draw');
  await click(p, 'Glow');
  const box = await art.boundingBox();
  await p.mouse.move(box.x + 30, box.y + 50);
  await p.mouse.down();
  await p.mouse.move(box.x + 90, box.y + 120, { steps: 13 });
  await p.mouse.up();
  await click(p, 'Undo edit');
  await click(p, 'Redo edit');
  await click(p, 'Stickers');
  await art.click({ position: { x: 60, y: 95 } });
  await click(p, 'Text');
  await p.getByLabel('Photo text').fill('For you');
  await shot(p, 'Doodle');
  await click(p, 'Send photo');
  await r.locator('.picture-cache img').last().waitFor();
  await click(p, 'Add');
  await click(p, 'Photos');
  await p.locator('input[type=file]').first().setInputFiles('public/app-192.png');
  await click(p, 'High definition');
  await shot(p, 'Lab');
  await click(p, 'AI portrait');
  await p.getByText('Finding portrait…').waitFor({ state: 'detached', timeout: 22000 });
  assert.equal(await p.getByText(/unavailable in this browser/).count(), 0);
  await click(dialog(p), 'View once');
  await p.getByPlaceholder('Add a caption…').fill('Secret caption');
  await click(p, 'Send photo');
  await fresh.click();
  await r.locator('.single-content').getByText('Secret caption').waitFor();
  await click(dialog(r), 'Close');
  await click(p, 'Add');
  await click(p, 'Live Draw');
  await p.locator('.ink-tools').waitFor();
  if (await p.locator('.ink-tools.folded').count()) await click(p, 'Show tools');
  assert.equal(await p.locator('.ink-brushes button[aria-label]').count(), 26);
  for (const name of [
    'Watercolor',
    'Airbrush',
    'Spray',
    'Crayon',
    'Pearl',
    'Double',
    'Fire',
    'Calligraphy',
    'Dots',
    'Sparkle',
  ])
    await p.getByTitle(name, { exact: true }).waitFor({ state: 'attached' });
  await click(p, 'Paper');
  await click(p, 'Fill shape');
  await click(p, 'Brush opacity');
  await p.locator('[aria-label="Opacity"]').fill('50');
  await p.mouse.move(110, 290);
  await p.mouse.down();
  await p.mouse.move(220, 325);
  await p.mouse.move(156, 368);
  await p.mouse.up();
  await p.waitForFunction(
    async (id) =>
      (await (await fetch('/api/sync')).json()).live.rooms[id].drawing.some((s) => s.filled && s.opacity === 0.5),
    b.id,
  );
  await shot(p, 'Draw');
  await click(p, 'Hide tools');
  await click(p, 'Show tools');
  await click(p, 'Done');
  console.log('Passed photo editing, freehand, stamps, text, HD preview, portrait model, captions and live drawing.');
  const jpg = await (await b.c.get(cover)).body();
  const createInstant = async () => {
    const upload = await post(a.c, 'media?peer=' + b.id + '&instant&once', jpg, 200, { 'Content-Type': 'image/jpeg' });
    await command(a, b, {
      op: 'send',
      message: {
        id: randomUUID(),
        by: a.id,
        at: Date.now(),
        text: 'Instant',
        kind: 'once',
        onceType: 'instantPhoto',
        url: upload.url,
      },
    });
    return upload.url;
  };
  const once = await createInstant();
  const access = await Promise.all([b.c.get(once), b.c.get(once)]);
  assert.deepEqual(access.map((x) => x.status()).sort(), [200, 410]);
  const expired = await createInstant(),
    key = expired.split('/').at(-1);
  await pool.query('update bkcho.media set created=1 where id=$1', [key]);
  assert.equal((await b.c.get(expired)).status(), 404);
  await pool.query("update bkcho.banner_media set created=now()-interval '2 days' where owner=$1", [a.id]);
  await pool.query('select bkcho.prune_images()');
  assert.equal((await pool.query('select id from bkcho.media where id=$1', [key])).rowCount, 0);
  assert.equal((await b.c.get(cover)).status(), 200);
  await post(a.c, 'session', { op: 'profileBanners', cards: [] });
  assert.equal((await b.c.get(cover)).status(), 404);
  await pool.query('select bkcho.prune_images()');
  assert.equal((await pool.query('select id from bkcho.banner_media where owner=$1', [a.id])).rowCount, 0);
  console.log('Passed simultaneous opens, expiry and cleanup of unattached media with active banner preservation.');
  assert.deepEqual(errors, []);
} catch (e) {
  await shot(p, 'Error');
  await shot(r, 'Other');
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await c.dispose();
  }
  await pool.end();
}
