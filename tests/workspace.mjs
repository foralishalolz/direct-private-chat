import { readFile } from 'node:fs/promises';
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
const errors = [];
let browser, p, r;
const btn = (page, name) => page.getByRole('button', { name, exact: true }).last();
const click = (page, name) => btn(page, name).click();
const dialog = (page) => page.getByRole('dialog').last();
const shot = async (page, name) => {
  if (!process.env.SCREENSHOTS || !page) return;
  await page.waitForTimeout(440);
  await page.screenshot({ path: '../workspace' + name + '.png' });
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
    permissions: ['camera', 'microphone', 'notifications'],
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

const clip = Buffer.from(
  'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAaaEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggaE7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAp3AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WI9JnasgyPJFqcgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QD+UCq4JCwgaC6gXiagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WI9JnasgyPJFpnyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAzLjAwMDAwMDAwMAAfQ7Z1RNvngQCj3oEAAIAwBwCdASqgAHgAAEcIhYWIhYSIAgICdaoD+AP6AgbD7wUQnFLSoTilpUJxS0qE4paVCcUtKhOKWlQnFLSoTilpUJsA/v7A6//xID6sdf/Ehf/pb3WTof/0pACjmIEAQwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQCFABECAAEQEAAYABhYL/QACICBDLAAo5iBAMgAEQIAARAQABgAGFgv9AAIgIEMsACjmIEBCwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQFNABECAAEQEAAYABhYL/QACICBDLAAo5iBAZAAEQIAARAQABgAGFgv9AAIgIEMsACjmIEB0wARAgABEBAUYABhYL/QACICBDLAAKOYgQIVABECAAEQEAAYABhYL/QACICBDLAAo5iBAlgAEQIAARAQABgAGFgv9AAIgIEMsACjmIECmwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQLdABECAAEQEAAYABhYL/QACICBDLAAo5iBAyAAEQIAARAQABgAGFgv9AAIgIEMsACjmIEDYwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQOlABECAAEQEAAYABhYL/QACICBDLAAo5iBA+gAEQIAARAQABgAGFgv9AAIgIEMsACjmIEEKwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQRtABECAAEQEAAYABhYL/QACICBDLAAo5iBBLAAEQIAARAQFGAAYWC/0AAiAgQywACjmIEE8wARAgABEBAAGAAYWC/0AAiAgQywAKOYgQU1ABECAAEQEAAYABhYL/QACICBDLAAo5iBBXgAEQIAARAQABgAGFgv9AAIgIEMsACjmIEFuwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQX9ABECAAEQEAAYABhYL/QACICBDLAAo5iBBkAAEQIAARAQABgAGFgv9AAIgIEMsACjmIEGgwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQbFABECAAEQEAAYABhYL/QACICBDLAAo5iBBwgAEQIAARAQABgAGFgv9AAIgIEMsACjmIEHSwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQeNABECAAEQEBRgAGFgv9AAIgIEMsAAo5iBB9AAEQIAARAQABgAGFgv9AAIgIEMsACjmIEIEwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQhVABECAAEQEAAYABhYL/QACICBDLAAo5iBCJgAEQIAARAQABgAGFgv9AAIgIEMsACjmIEI2wARAgABEBAAGAAYWC/0AAiAgQywAKOYgQkdABECAAEQEAAYABhYL/QACICBDLAAo5iBCWAAEQIAARAQABgAGFgv9AAIgIEMsACjmIEJowARAgABEBAAGAAYWC/0AAiAgQywAKOYgQnlABECAAEQEAAYABhYL/QACICBDLAAo5iBCigAEQIAARAQABgAGFgv9AAIgIEMsACjmIEKawARAgABEBAUYABhYL/QACICBDLAAKOYgQqtABECAAEQEAAYABhYL/QACICBDLAAo5iBCvAAEQIAARAQABgAGFgv9AAIgIEMsACjmIELMwARAgABEBAAGAAYWC/0AAiAgQywAKOYgQt1ABECAAEQEAAYABhYL/QACICBDLAAHFO7a5G7j7OBALeK94EB8YIBo/CBAw==',
  'base64',
);
try {
  const a = await create('Aster'),
    b = await create('Mila'),
    c = await create('Outside');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  await message(a, b, 'First message');
  await message(b, a, 'Hello');
  for (let i = 0; i < 70; i++) await message(a, b, 'History ' + i);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  p = await page(a, 1440);
  r = await page(b, 390);
  await p.locator('.convo-inner').first().waitFor();
  await shot(p, 'HomePC');
  await shot(r, 'HomePhone');
  await r.locator('.convo-inner').filter({ hasText: 'Aster' }).click({ button: 'right' });
  const dlg = dialog(r);
  await dlg.locator('.peek-letter').last().waitFor();
  assert.equal(await dlg.getByLabel('Quick reply', { exact: true }).count(), 0);
  assert.equal(await r.locator('.chat.full').count(), 0);
  await r.locator('.peek-log').evaluate((n) => (n.scrollTop = 0));
  await dlg.locator('.peek-letter').count();
  await dlg.locator('.peek-letter').filter({ hasText: 'History 0' }).waitFor({ timeout: 15000 });
  await shot(r, 'PreviewHistory');
  await dlg.locator('.peek-letter').filter({ hasText: 'History 0' }).dblclick();
  await dlg.getByLabel('Quick reply', { exact: true }).fill('Reply from preview');
  await btn(dlg, 'Send quick reply').click();
  await dlg.getByText('Reply from preview', { exact: false }).first().waitFor();
  assert.equal(await r.locator('.chat.full').count(), 0);
  await shot(r, 'QuickReply');
  await click(r, 'Close');
  await r.locator('.peek-sheet').waitFor({ state: 'hidden' });
  await openChat(p);
  await openChat(r);
  await p.locator('.chat.full').getByText('Reply from preview', { exact: true }).waitFor();
  assert((await p.locator('.thread-stack').evaluate((n) => n.clientWidth)) < 1440);
  await shot(p, 'ChatPC');
  await click(p, 'Full screen chat');
  assert.equal(await p.locator('.thread-stack').evaluate((n) => n.clientWidth), 1440);
  await click(p, 'Show conversations');
  await click(p, 'Add');
  await click(p, 'Videos');
  await p
    .locator('.video-picker input[type=file]')
    .setInputFiles({ name: 'sample.webm', mimeType: 'video/webm', buffer: clip });
  await click(p, 'Send 1 video');
  await btn(r, 'Play shared video').waitFor({ timeout: 15000 });
  await click(r, 'Play shared video');
  await r.waitForFunction(() => document.querySelector('.video-message video')?.videoWidth > 0);
  await shot(r, 'VideoPhone');
  const direct = (await get(a.c)).live.rooms[b.id].letters.find((m) => m.kind === 'video').url;
  assert.equal((await c.c.get(direct)).status(), 404);
  assert.equal((await b.c.get(direct, { headers: { range: 'bytes=0-9' } })).status(), 206);
  await click(p, 'Back');
  await p.locator('.thread-stack').waitFor({ state: 'hidden' });
  await click(r, 'Back');
  await r.locator('.thread-stack').waitFor({ state: 'hidden' });
  await p.locator('.inbox-views').getByRole('button', { name: 'Groups', exact: true }).click();
  await click(p, 'New group');
  await p.getByPlaceholder('Group name').fill('Studio');
  await p.locator('.club-pick').first().click();
  await click(p, 'Create group');
  await p.getByPlaceholder('Group message').waitFor();
  const gid = (await get(a.c, 'groups')).groups[0].id;
  await click(r, 'Join group');
  await r.getByPlaceholder('Group message').waitFor();
  await p.getByPlaceholder('Group message').fill('https://example.com/watch');
  await click(p, 'Send to group');
  await click(p, 'Send group videos');
  await p
    .locator('.video-picker input[type=file]')
    .setInputFiles({ name: 'group.webm', mimeType: 'video/webm', buffer: clip });
  await click(p, 'Send 1 video');
  await btn(r, 'Play shared video').waitFor();
  await click(r, 'Play shared video');
  await r.waitForFunction(() => document.querySelector('.group-video video')?.videoWidth > 0);
  await shot(r, 'GroupVideo');
  await click(r, 'Videos');
  await r.locator('.group-video').waitFor();
  await r.waitForFunction(() => document.querySelectorAll('.club-bubble').length === 1);
  const g = (await get(a.c, 'groups?id=' + gid + '&view=videos')).messages[0];
  assert(g.video);
  assert.equal((await c.c.get(g.video)).status(), 404);
  assert.equal((await r.context().request.get(g.video, { headers: { range: 'bytes=0-9' } })).status(), 206);
  await post(b.c, 'groups', { op: 'leave', gid });
  assert.equal((await b.c.get(g.video)).status(), 404);
  assert.equal(
    (await c.c.post('/api/media?group=' + gid, { data: clip, headers: { 'Content-Type': 'video/webm' } })).status(),
    403,
  );
  await click(p, 'Links');
  await p.locator('.group-copy-link').waitFor();
  await click(p, 'Chat');
  await click(p, 'Group info');
  await p.getByLabel('Find group member').fill('zzzzz');
  assert.equal(await p.locator('.club-member').count(), 0);
  await shot(p, 'GroupInfo');
  console.log(
    'Desktop split/full, 70-message scrollback, preview reply, video playback, group collection/access/leave and member search passed.',
  );
  assert.deepEqual(errors, []);
} catch (e) {
  await shot(p, 'Fail');
  await shot(r, 'FailOther');
  throw e;
} finally {
  await browser?.close();
  for (const { c } of users) {
    await post(c, 'session', { op: 'deleteAccount', password: pass, confirmation: 'DELETE' });
    await c.dispose();
  }
  await pool.end();
}
