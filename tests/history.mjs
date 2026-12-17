import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { request, chromium } from 'playwright';
// Only on a throwaway local database with the app pointing at this stub.
const baseURL = 'http://localhost:3000';
if (
  new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1' ||
  process.env.LEGACY_SUPABASE_URL !== 'http://127.0.0.1:3812'
)
  throw Error('Needs local test database and mock Auth.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const password = randomUUID();
const server = createServer(async (req, res) => {
  if (req.url.includes('logout')) return res.end();
  let input = '';
  for await (const part of req) input += part;
  const body = JSON.parse(input);
  const { rows } = await pool.query('select id from auth.users where email=$1', [body.email]);
  if (body.password !== password || !rows[0]) {
    res.writeHead(400);
    return res.end();
  }
  res.end(JSON.stringify({ access_token: 'stub', user: rows[0] }));
});
server.listen(3812, '127.0.0.1');
const sessions = [];
try {
  if (!(await pool.query("select to_regclass('public.profiles') present")).rows[0].present)
    await pool.query(await readFile('tests/legacy-schema.sql', 'utf8'));
  const sql = await readFile('supabase/migrations/20261214122616_restore_history.sql', 'utf8');
  await pool.query(sql);
  await pool.query(sql);
  const clients = await Promise.all(
    [1, 2, 3].map(async (i) => {
      const c = await request.newContext({ baseURL });
      sessions.push(c);
      const r = await c.post('/api/session', { data: { op: 'login', username: 'qa_old_' + i, password } });
      assert.equal(r.status(), 200);
      const boot = await r.json();
      return {
        c,
        user: boot.user,
        rooms: boot.live.rooms,
        get: async (q = '') => (await c.get('/api/history' + q)).json(),
      };
    }),
  );
  const [a, b, c] = clients;
  assert.equal(a.rooms[b.user.id].letters.length, 24);
  assert.equal(b.rooms[a.user.id].letters.length, 5);
  const threads = await a.get();
  assert.equal(threads.length, 2);
  const dm = threads.find((t) => t.peer);
  assert.equal(dm.total, 120);
  const prefix = '?thread=' + dm.thread;
  const data = await a.get(prefix);
  assert.equal(data.messages.length, 50);
  assert.equal(data.more, true);
  assert.equal((await a.get(prefix + '&before=' + data.messages.at(-1).id)).messages[0].body, 'history 51');
  assert.equal((await b.get(prefix)).messages.length, 5);
  assert.deepEqual(await c.get(), []);
  assert.equal((await c.get(prefix)).messages.length, 0);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({
      storageState: await a.c.storageState(),
      viewport: { width: 360, height: 760 },
    });
    page.setDefaultTimeout(6500);
    await page.goto(baseURL);
    assert.equal(await page.locator('.inbox .group-item').count(), 0);
    await page.getByRole('button', { name: 'Filter messages' }).click();
    assert.equal(await page.getByText('Earlier groups').count(), 0);
    await page.getByRole('button', { name: 'Filter messages' }).click();
    const search = page.getByPlaceholder('Search chats and people');
    await search.fill('members only');
    await page.locator('.search-hits button').first().click();
    await page.getByRole('dialog').getByText('members only').waitFor();
    await page.keyboard.press('Escape');
    await search.fill('');
    await page.locator('.convo-inner').first().click();
    const thread = page.locator('.chat-scroll');
    await thread.getByText('history 1', { exact: true }).waitFor();
    await thread.evaluate((el) => (el.scrollTop = 0));
    await thread.getByText('history 50', { exact: true }).waitFor();
    await page.getByRole('searchbox', { name: 'Search conversation' }).click();
    await page.getByPlaceholder('Search messages').fill('history 117');
    await page.locator('.search-hits button').first().click();
    await thread.getByText('history 117', { exact: true }).waitFor();
    await thread.getByText('history 68', { exact: true }).waitFor();
    await page.locator('.newer-page').click();
    await thread.getByText('history 54', { exact: true }).waitFor();
    assert.equal(await thread.locator('.letter-wrap').count(), 120);
    console.log('Scrolled to older chat, jumped to a search hit and paged back toward recent messages.');
  } finally {
    await browser.close();
  }
  console.log('Restore replay, identity, per-user clearing, pagination, private group UI and isolation passed.');
} finally {
  server.close();
  await Promise.all(sessions.map((c) => c.dispose()));
  await pool.end();
}
