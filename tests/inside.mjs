import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, request } from 'playwright';
import { Pool } from 'pg';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') throw Error('Only for disposable local data');
const baseURL = 'http://localhost:3000';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const tmp = await mkdtemp(join(tmpdir(), 'inside-'));
const post = async (ctx, path, data) => {
  const res = await ctx.post('/api/' + path, { data });
  assert(res.ok(), path + ' ' + res.status() + ' ' + (await res.text()).slice(0, 110));
  return res.json();
};
const live = async (ctx) => (await (await ctx.get('/api/sync')).json()).live;
const reg = async (name) => {
  const c = await request.newContext({ baseURL });
  const { user } = await post(c, 'session', {
    op: 'register',
    password: randomUUID(),
    profile: { name, username: 'qa_' + randomUUID().slice(0, 8), pic: '', bio: '' },
  });
  return { c, id: user.id };
};
const errors = [];
const page = async (u) => {
  const p = await browser.newPage({
    baseURL,
    storageState: await u.c.storageState(),
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
};
const click = (p, name) => p.getByRole('button', { name, exact: true }).last().click();
const eventually = async (fn) => {
  for (let i = 0; i < 30; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 240));
  }
  throw Error('Expected live update');
};
try {
  const a = await reg('Ruby'),
    b = await reg('Sage'),
    c = await reg('Fern');
  await post(a.c, 'social', { op: 'invite', peer: b.id });
  await post(b.c, 'social', { op: 'accept', peer: a.id });
  const p = await page(a),
    q = await page(b);
  await p.goto('/?pair=' + b.id);
  await p.getByRole('button', { name: 'Pair up', exact: true }).waitFor();
  assert.equal(await p.getByRole('button', { name: /^(Play|Love Space)$/ }).count(), 0);
  await click(p, 'Pair up');
  await eventually(async () => (await live(b.c)).rooms[a.id]?.letters.some((l) => l.kind === 'request'));
  assert(!(await live(b.c)).rooms[a.id].bond.active);
  await q.goto('/');
  await click(q, 'You');
  await click(q, 'Partner');
  await click(q, 'Invite partner');
  await q.locator('svg.connect-qr').waitFor();
  await q.getByRole('dialog').last().getByRole('button', { name: 'Back', exact: true }).click();
  await q.getByLabel('Friend or invite code').fill(a.id.replaceAll('-', '').slice(0, 10));
  await q.locator('.pair-list button').first().click();
  await click(q, 'Accept Couple Request');
  await eventually(async () => (await live(a.c)).rooms[b.id]?.bond.active);
  await q.goto('/?pair=' + a.id);
  for (const name of ['Play', 'Love Space']) await q.getByRole('button', { name, exact: true }).waitFor();
  console.log('Friend QR, invite link, short code and explicit two-way pairing passed.');
  await p.goto('/');
  await click(p, 'Moments');
  await p.locator('.moment-tabs').waitFor();
  await p.reload();
  await p.locator('.moment-tabs').waitFor();
  await click(p, 'New Moment');
  await p.locator('.moment-sources').getByRole('button', { name: 'Camera', exact: true }).click();
  await p.getByLabel('Live camera').waitFor({ state: 'attached' });
  await p
    .getByText(/Allow camera|Camera in use|No camera|Camera access|camera permission/i)
    .first()
    .waitFor();
  await p.reload();
  await click(p, 'New Moment');
  const clip = join(tmp, 'silent.webm');
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=violet:s=160x240:d=1',
    '-an',
    '-c:v',
    'libvpx',
    '-threads',
    '1',
    clip,
  ]);
  await p.getByLabel('Choose video').setInputFiles(clip);
  await p.getByLabel('Write a caption').fill('Clip check');
  await click(p, 'Share Moment');
  await p.locator('.moment-compose').waitFor({ state: 'detached' });
  await click(p, 'Clips');
  await p.locator('.post-card video').first().waitFor();
  const moment = (await live(b.c)).moments.find((m) => m.text === 'Clip check');
  assert(moment?.video && moment.pic);
  assert.equal(moment.audience, 'friends');
  const exportResponse = await a.c.get('/api/export');
  assert.equal(exportResponse.status(), 200);
  const profile = await exportResponse.json();
  assert.equal(profile.profile.id, a.id);
  assert.deepEqual(
    profile.friends.map((person) => person.id),
    [b.id],
  );
  assert.equal(profile.moments[0].video, moment.video);
  assert(!/password|session|recovery|token|secret/i.test(JSON.stringify(profile)));
  const guest = await request.newContext({ baseURL });
  assert.equal((await guest.get('/api/export')).status(), 401);
  await guest.dispose();
  assert(!(await live(c.c)).moments.some((m) => m.id === moment.id));
  const part = await b.c.get(moment.video, { headers: { Range: 'bytes=0-7' } });
  assert.equal(part.status(), 206);
  assert.equal((await part.body()).length, 8);
  assert.equal((await b.c.get(moment.pic)).status(), 200);
  assert.equal((await c.c.get(moment.pic)).status(), 404);
  assert.equal((await c.c.get(moment.video)).status(), 404);
  await q.goto('/');
  await click(q, 'Moments');
  await click(q, 'Clips');
  await q.waitForFunction(() => document.querySelector('.post-card video')?.videoWidth === 160);
  const otherId = randomUUID();
  await post(a.c, 'sync', {
    op: 'publish',
    post: { id: otherId, pic: moment.pic, story: true, audience: 'friends', text: 'Another frame', place: '' },
  });
  await q.reload();
  await q.locator('.story-tile').nth(1).getByRole('button').click();
  const caption = q.locator('.story-caption');
  await caption.getByText('Clip check').waitFor();
  await q.locator('.story-frame').dispatchEvent('wheel', { deltaY: 120 });
  await caption.getByText('Another frame').waitFor();
  await click(q, 'Close story');
  await post(a.c, 'sync', { op: 'moment', id: otherId, change: 'delete' });
  await p.locator('.story-tile').first().getByRole('button').first().click();
  await click(p.locator('.story-view'), 'Add to Highlights');
  await eventually(async () => (await live(b.c)).moments.some((m) => m.id === moment.id && m.highlighted));
  await click(p, 'Close story');
  await click(p, 'You');
  await p.locator('.profile-counts button').filter({ hasText: 'Highlight' }).getByText('1', { exact: true }).waitFor();
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const old = Date.now() - 3 * 86400000;
    await db.query("update bkcho.moments set created=$2,post=jsonb_set(post,'{at}',to_jsonb($2::bigint)) where id=$1", [
      moment.id,
      old,
    ]);
    const aged = await db.query('update bkcho.media set created=$2 where id=$1', [moment.pic.split('/').pop(), old]);
    assert.equal(aged.rowCount, 1);
    await db.query('select bkcho.prune_images()');
    assert((await live(b.c)).moments.some((m) => m.id === moment.id && m.highlighted));
    assert.equal((await b.c.get(moment.pic)).status(), 200);
    assert.equal((await c.c.get(moment.pic)).status(), 404);
    assert.equal((await b.c.get(moment.video)).status(), 200);
    console.log('Three-day-old highlight, media cleanup and original audience passed.');
  } finally {
    await db.end();
  }
  await post(a.c, 'sync', { op: 'moment', id: moment.id, change: 'delete' });
  assert.equal((await b.c.get(moment.pic)).status(), 404);
  assert.equal((await b.c.get(moment.video)).status(), 404);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const history = Array.from({ length: 107 }, (_, i) => ({
      id: randomUUID(),
      person: b.id,
      type: 'outgoing',
      at: Date.now() - i * 3600000,
      seconds: i,
    }));
    await pool.query("update bkcho.accounts set desk=jsonb_set(desk,'{calls}',$1::jsonb) where id=$2", [
      JSON.stringify(history),
      a.id,
    ]);
  } finally {
    await pool.end();
  }
  const calls = await page(a);
  await calls.goto('/');
  await click(calls, 'Calls');
  const rows = calls.locator('.recent-window .recent-item');
  await rows.first().waitFor();
  assert((await rows.count()) < 30);
  const last = calls.locator('.recent-window [aria-posinset="107"]');
  await calls.locator('.recent-window').evaluate((el) => {
    const s = el.closest('.scroll');
    s.scrollTop = s.scrollHeight;
  });
  await last.waitFor();
  assert((await rows.count()) < 30);
  assert.equal(await last.locator('.avatar .initials').innerText(), 'S');
  await click(calls, 'You');
  await click(calls, 'Settings');
  const dl = calls.waitForEvent('download');
  await click(calls, 'Export profile data');
  assert.equal((await dl).suggestedFilename(), 'bitchat-profile.json');
  assert.equal(await calls.locator('.app-canvas').evaluate((el) => el.scrollLeft), 0);
  console.log('107 call entries, avatar fallback and profile export download passed.');
  assert.deepEqual(errors, []);
  console.log(
    'Tab restore, camera failure, real silent video upload, playback, byte ranges, audience rules and revocation passed.',
  );
} finally {
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
