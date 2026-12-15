-- Reusable originals are private and separate from the 24-hour photo store.
create table if not exists bkcho.stickers (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references bkcho.accounts(id) on delete cascade,
  kind text not null check (kind in ('emoji','sticker')),
  name text not null check (length(name) between 1 and 40),
  mime text not null,
  bytes bytea not null,
  size integer not null check (size between 1 and 20971520 and octet_length(bytes) <= size),
  saved boolean not null default true,
  used boolean not null default false,
  created timestamptz not null default now()
);
create index if not exists stickers_owner on bkcho.stickers(owner, created desc) where saved;
alter table bkcho.stickers enable row level security;
revoke all on bkcho.stickers from public;
do $privacy$
begin
  if exists(select from pg_roles where rolname='anon') then
    revoke all on bkcho.stickers from anon;
  end if;
  if exists(select from pg_roles where rolname='authenticated') then
    revoke all on bkcho.stickers from authenticated;
  end if;
end $privacy$;
