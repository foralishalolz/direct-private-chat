import { chromium, request } from 'playwright';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { Pool } from 'pg';
import assert from 'node:assert/strict';

// Disposable local replicas only. The stub never receives a real user's password.
if (
  new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1' ||
  process.env.LEGACY_SUPABASE_URL !== 'http://127.0.0.1:3812'
)
  throw Error('Requires a disposable local DB and mock Auth.');
const baseURL = 'http://localhost:3000';
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const username = 'qa_' + randomUUID().slice(0, 8),
  password = '✨ ' + randomUUID();
let status = 402,
  id,
  browser;
const gateway = createServer((req, res) => {
  req.resume();
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error_code: status === 400 ? 'invalid_credentials' : 'unavailable' }));
});
await new Promise((done) => gateway.listen(3812, '127.0.0.1', done));
const c = await request.newContext({ baseURL });
const post = (data) => c.post('/api/session', { data });
try {
  await pool.query(`
    create schema if not exists extensions;
    create extension if not exists pgcrypto with schema extensions;
    create schema if not exists auth;
    create table if not exists auth.users(id uuid, email text);
    alter table auth.users add column if not exists encrypted_password text,
      add column if not exists email_confirmed_at timestamptz, add column if not exists banned_until timestamptz,
      add column if not exists is_anonymous boolean default false, add column if not exists is_sso_user boolean default false,
      add column if not exists deleted_at timestamptz;
    create table if not exists auth.mfa_factors(user_id uuid,status text);
  `);
  const registered = await post({
    op: 'register',
    profile: { name: 'Sign In QA', username, pic: '', bio: '' },
    password,
  });
  assert.equal(registered.status(), 200);
  id = (await registered.json()).user.id;
  await post({ op: 'logout' });
  await pool.query(
    "insert into auth.users(id,email,encrypted_password,email_confirmed_at) values($1,$2,extensions.crypt($3,extensions.gen_salt('bf')),now())",
    [id, username + '@chat.local', password],
  );
  await pool.query('update bkcho.accounts set password=$2 where id=$1', [id, 'supabase:' + username]);
  const attempt = async (expected, pass = password) => {
    const response = await post({ op: 'login', username, password: pass });
    assert.equal(response.status(), expected);
    if (expected !== 200) assert.equal((await (await post({ op: 'check' })).json()).owner, null);
  };
  await attempt(401, 'wrong-password');
  await pool.query("insert into auth.mfa_factors values($1,'verified')", [id]);
  await attempt(401);
  await pool.query('delete from auth.mfa_factors where user_id=$1', [id]);
  await pool.query("update auth.users set banned_until=now()+interval '1 hour' where id=$1", [id]);
  await attempt(401);
  await pool.query('update auth.users set banned_until=null where id=$1', [id]);
  status = 400;
  await attempt(401);
  status = 429;
  await attempt(429);
  status = 503;
  await attempt(503);
  status = 402;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage({ baseURL, viewport: { width: 360, height: 790 }, hasTouch: true });
  page.setDefaultTimeout(9500);
  await page.goto('/');
  const signIn = () => page.getByRole('button', { name: 'Sign In', exact: true }).last().click();
  await signIn();
  await page.getByPlaceholder('@username').fill('@' + username.toUpperCase());
  await page.locator('input[type=password]').fill('bad');
  await signIn();
  await page.getByRole('alert').filter({ hasText: 'Check your username' }).waitFor();
  assert(!(await page.getByText(/Use your original username|\.new to open/).count()));
  // Simulate password-manager autofill with no input event.
  await page.locator('input[type=password]').evaluate((el, value) => {
    el.value = value;
  }, password);
  await signIn();
  await page.getByRole('button', { name: 'Notifications', exact: true }).waitFor();
  assert.equal((await (await page.request.post('/api/session', { data: { op: 'check' } })).json()).owner, id);
  console.log(
    'Imported login during HTTP 402, autofill, credential rejection, MFA, suspension, throttling and outage handling passed.',
  );
} finally {
  await browser?.close();
  gateway.close();
  await c.dispose();
  if (id) {
    await pool.query('delete from auth.mfa_factors where user_id=$1', [id]);
    await pool.query('delete from auth.users where id=$1', [id]);
    await pool.query('delete from bkcho.accounts where id=$1', [id]);
    await pool.query('delete from bkcho.audit_log where account=$1', [id]);
  }
  await pool.end();
}
