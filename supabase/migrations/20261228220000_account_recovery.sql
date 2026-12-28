-- No profile data or session tokens are exposed through the social API.
create table if not exists bkcho.account_recovery (
  account uuid primary key references bkcho.accounts(id) on delete cascade,
  email text,
  backup_hash text unique,
  verified boolean not null default false,
  challenge_hash text,
  challenge_kind text check (challenge_kind in ('verify', 'reset')),
  challenge_until timestamptz,
  sent_at timestamptz
);
create table if not exists bkcho.auth_windows (
  bucket text primary key,
  expires timestamptz not null,
  uses integer not null
);
create index if not exists auth_window_expiry on bkcho.auth_windows(expires);
alter table bkcho.account_recovery enable row level security;
alter table bkcho.auth_windows enable row level security;
revoke all on bkcho.account_recovery, bkcho.auth_windows from public;
do $$
begin
  if exists(select from pg_roles where rolname='anon') then
    revoke all on bkcho.account_recovery, bkcho.auth_windows from anon;
  end if;
  if exists(select from pg_roles where rolname='authenticated') then
    revoke all on bkcho.account_recovery, bkcho.auth_windows from authenticated;
  end if;
end $$;
