-- Media is owned by an account. Access is re-evaluated against its current profile on each read.
create table if not exists bkcho.banner_media(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references bkcho.accounts(id) on delete cascade,
 mime text not null check (mime in ('image/jpeg','audio/wav')),
 bytes bytea not null check(octet_length(bytes) between 1 and 3145728),
 created timestamptz not null default now()
);
create index if not exists banner_media_owner on bkcho.banner_media(owner,created);
alter table bkcho.banner_media enable row level security;
revoke all on bkcho.banner_media from public;
do $privacy$
begin
 if exists(select from pg_roles where rolname='anon') then
  revoke all on bkcho.banner_media from anon;
 end if;
 if exists(select from pg_roles where rolname='authenticated') then
  revoke all on bkcho.banner_media from authenticated;
 end if;
end $privacy$;

-- Extend daily media expiry to Instants and abandoned banner drafts.
create or replace function bkcho.prune_images() returns void language plpgsql set search_path='' as $$
declare cutoff bigint:=floor(extract(epoch from clock_timestamp())*1000)-86400000;
begin
 delete from bkcho.import_files f using bkcho.media m where f.id=m.id and m.created<=cutoff;
 update bkcho.accounts a set pic='/media/sunset.webp' from bkcho.media m
 where a.id=m.owner and a.pic='/api/media/'||m.id and m.created<=cutoff and m.mime like 'image/%';
 delete from bkcho.moments p using bkcho.media m where p.post->>'pic'='/api/media/'||m.id and m.created<=cutoff;
 delete from bkcho.media m where (mime like 'image/%' or mime like 'partial:%' or mime like 'instant:%') and created<=cutoff and not exists(select 1 from bkcho.plans where image=m.id);
 delete from bkcho.banner_media b where b.created<now()-interval '1 day'
 and not exists (select from bkcho.accounts a where a.id=b.owner and a.desk->'profileBanners' @> jsonb_build_array(jsonb_build_object('asset',b.id::text)));
 delete from bkcho.call_signals where at<=cutoff+86340000;
end $$;
revoke all on function bkcho.prune_images() from public;
