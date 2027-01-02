import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import { db, pool } from '../src/db';

const tables = [
  'accounts',
  'app_sessions',
  'audit_log',
  'call_records',
  'call_signals',
  'conversations',
  'media',
  'moments',
  'reports',
  'web_push_devices',
];
async function install() {
  if (process.env.BITCHAT_SCHEMA !== 'bkcho')
    throw Error('Set BITCHAT_SCHEMA=bkcho to install only this private namespace.');
  if (!process.env.DATABASE_URL || new URL(process.env.DATABASE_URL).port === '6543')
    throw Error('Use a direct or session-mode PostgreSQL connection.');
  const script = await readFile(resolve('supabase/migrations/20261213064503_bkcho_232_isolated_schema.sql'), 'utf8');
  const status=(await readFile(resolve('supabase/migrations/20261215120000_app_status.sql'),'utf8')).split('-- Grant access')[0];
  const highlights = await readFile(resolve('supabase/migrations/20270102000100_keep_highlights.sql'), 'utf8');
  const recovery = await readFile(resolve('supabase/migrations/20261228220000_account_recovery.sql'), 'utf8');
  const groups = await readFile(resolve('supabase/migrations/20261215141500_group_chats.sql'), 'utf8');
  const explicit = await readFile(resolve('supabase/migrations/20261215141600_explicit_friendships.sql'), 'utf8');
  const banners = await readFile(resolve('supabase/migrations/20261215052000_profile_banners.sql'), 'utf8');
  const stickers = await readFile(resolve('supabase/migrations/20261215045000_stickers.sql'), 'utf8');
  const follows = await readFile(resolve('supabase/migrations/20261214221500_follow_requests.sql'), 'utf8');
  const composer = await readFile(resolve('supabase/migrations/20261214172750_composer_delivery.sql'), 'utf8');
  const liveTools = await readFile(resolve('supabase/migrations/20261214165736_live_tools.sql'), 'utf8');
  const restore = await readFile(resolve('supabase/migrations/20261214122616_restore_history.sql'), 'utf8');
  const hardening = await readFile(resolve('supabase/migrations/20261214113736_secure_bkcho_storage.sql'), 'utf8');
  await db.transaction(async (tx) => {
    const current = await tx.execute(sql`select table_name from information_schema.tables where table_schema='bkcho'`);
    const present = new Set(current.rows.map((v) => v.table_name));
    if (tables.every((t) => present.has(t))) {
      await tx.execute(sql.raw(hardening));
      await tx.execute(sql.raw(restore));
      await tx.execute(sql.raw(liveTools));
      await tx.execute(sql.raw(composer));
      await tx.execute(sql.raw(follows));
      await tx.execute(sql.raw(stickers));
      await tx.execute(sql.raw(banners));
      await tx.execute(sql.raw(status));
      await tx.execute(sql.raw(groups));
      await tx.execute(sql.raw(explicit));
      await tx.execute(sql.raw(recovery));
      await tx.execute(sql.raw(highlights));
      console.log('Checked existing BkCho tables, access controls and indexes.');
      return;
    }
    if (present.size) throw Error('An incomplete bkcho schema already exists. Review it manually.');
    for (const block of script.split('--> statement-breakpoint')) {
      const statement = block.trim();
      if (statement) await tx.execute(sql.raw(statement));
    }
    await tx.execute(sql.raw(hardening));
    await tx.execute(sql.raw(restore));
    await tx.execute(sql.raw(liveTools));
    await tx.execute(sql.raw(composer));
    await tx.execute(sql.raw(follows));
    await tx.execute(sql.raw(stickers));
    await tx.execute(sql.raw(banners));
    await tx.execute(sql.raw(status));
    await tx.execute(sql.raw(groups));
    await tx.execute(sql.raw(explicit));
    await tx.execute(sql.raw(recovery));
    await tx.execute(sql.raw(highlights));
    const result = await tx.execute(sql`select table_name from information_schema.tables where table_schema='bkcho'`);
    if (!tables.every((k) => result.rows.some((r) => r.table_name === k)))
      throw Error('Installation incomplete. Rolled back.');
    console.log('Installed bitchat 2.40 in bkcho.');
  });
}
install()
  .catch((e) => {
    console.error('Installation failed:', e instanceof Error ? e.message.split('\n')[0] : 'unknown error');
    process.exitCode = 1;
  })
  .finally(() => pool.end());
