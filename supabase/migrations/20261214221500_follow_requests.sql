-- Following is directional. It grants no friendship, message or partner privileges.
create table if not exists bkcho.follows (
  follower uuid not null references bkcho.accounts(id) on delete cascade,
  target uuid not null references bkcho.accounts(id) on delete cascade,
  accepted boolean not null default false,
  requested_at timestamptz not null default now(),
  primary key (follower, target),
  check (follower <> target)
);
create index if not exists follows_inbox on bkcho.follows(target, accepted, requested_at desc);
alter table bkcho.follows enable row level security;
revoke all on bkcho.follows from public;
do $privacy$
begin
  if exists(select from pg_roles where rolname='anon') then
    revoke all on bkcho.follows from anon;
  end if;
  if exists(select from pg_roles where rolname='authenticated') then
    revoke all on bkcho.follows from authenticated;
  end if;
end $privacy$;
