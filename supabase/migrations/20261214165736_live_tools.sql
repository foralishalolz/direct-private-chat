alter table bkcho.accounts add column if not exists active_ms bigint;
alter table bkcho.accounts add column if not exists activity text;
create table if not exists bkcho.friends(
 sender uuid references bkcho.accounts on delete cascade, recipient uuid references bkcho.accounts on delete cascade,
 accepted boolean not null default false, primary key(sender,recipient),check(sender<>recipient));
create unique index if not exists friends_pair on bkcho.friends(least(sender,recipient),greatest(sender,recipient));
create index if not exists friend_recipient on bkcho.friends(recipient);
alter table bkcho.friends enable row level security;
create or replace view bkcho.edges with(security_invoker=true) as
 select sender as person, recipient as friend from bkcho.friends where accepted
 union all select recipient,sender from bkcho.friends where accepted;
create or replace function bkcho.befriend() returns trigger language plpgsql set search_path='' as $$
begin
 if (new.room->'letters' @> jsonb_build_array(jsonb_build_object('by',new.a))
 and new.room->'letters' @> jsonb_build_array(jsonb_build_object('by',new.b))
 and (tg_op='INSERT' or not (
  old.room->'letters' @> jsonb_build_array(jsonb_build_object('by',new.a))
  and old.room->'letters' @> jsonb_build_array(jsonb_build_object('by',new.b)))))
 or (new.room->'bond'->>'active'='true' and (tg_op='INSERT' or old.room->'bond'->>'active' is distinct from 'true')) then
 insert into bkcho.friends values(new.a,new.b,true)
 on conflict (least(sender,recipient),greatest(sender,recipient)) do update set accepted=true where not bkcho.friends.accepted;
 end if;
 return new;
end $$;
drop trigger if exists connect_friends on bkcho.conversations;
create trigger connect_friends after insert or update of room on bkcho.conversations for each row execute function bkcho.befriend();
insert into bkcho.friends select a,b,true from bkcho.conversations where not exists(select from bkcho.imports where source='live-tools') and (
 (room->'letters' @> jsonb_build_array(jsonb_build_object('by',a)) and room->'letters' @> jsonb_build_array(jsonb_build_object('by',b)))
 or room->'bond'->>'active'='true') on conflict do nothing;
create table if not exists bkcho.plans(
 id uuid primary key default gen_random_uuid(),owner uuid not null references bkcho.accounts on delete cascade,
 peer uuid references bkcho.accounts on delete cascade,kind text not null check(kind in ('note','live','capsule','later')),
 body text not null, image uuid references bkcho.media on delete set null,due bigint,changed bigint not null,version int not null default 1
);
create index if not exists plans_due on bkcho.plans(due) where due is not null;
create index if not exists plans_owner on bkcho.plans(owner);
create index if not exists plans_peer on bkcho.plans(peer);
alter table bkcho.plans enable row level security;
create table if not exists bkcho.job_key (id int primary key, token text not null);
alter table bkcho.job_key enable row level security;
insert into bkcho.job_key values(1,gen_random_uuid()::text||gen_random_uuid()::text) on conflict do nothing;
revoke all on bkcho.job_key,bkcho.friends,bkcho.edges,bkcho.plans from public;
create index if not exists media_ttl on bkcho.media(created);
create or replace function bkcho.prune_images() returns void language plpgsql set search_path='' as $$
declare cutoff bigint:=floor(extract(epoch from clock_timestamp())*1000)-86400000;
begin
 delete from bkcho.import_files f using bkcho.media m where f.id=m.id and m.created<=cutoff;
 update bkcho.accounts a set pic='/media/sunset.webp' from bkcho.media m
 where a.id=m.owner and a.pic='/api/media/'||m.id and m.created<=cutoff and m.mime like 'image/%';
 delete from bkcho.moments p using bkcho.media m where p.post->>'pic'='/api/media/'||m.id and m.created<=cutoff;
 delete from bkcho.media m where (mime like 'image/%' or mime like 'partial:%') and created<=cutoff and not exists(select 1 from bkcho.plans where image=m.id);
 delete from bkcho.call_signals where at<=cutoff+86340000;
end $$;
revoke all on function bkcho.prune_images() from public;
do $setup$
begin
 if exists(select from pg_extension where extname='pg_cron') and exists(select from pg_extension where extname='pg_net') then
 perform cron.schedule('bkcho-minute','* * * * *',$job$
 select bkcho.prune_images();
 select net.http_post(url:='https://bitchwyat.vercel.app/api/tick',headers:=jsonb_build_object('content-type','application/json','x-job-key',token),body:='{}'::jsonb,timeout_milliseconds:=30000)
 from bkcho.job_key where id=1 and exists (select from bkcho.plans where due<=extract(epoch from now())*1000);
 $job$);
 end if;
 if not exists(select from bkcho.imports where source='live-tools') then
 update bkcho.accounts set desk=desk||'{"dark":true}'::jsonb;
 if to_regclass('public.privacy_settings') is not null then
 update bkcho.accounts a set desk=desk||'{"presence":false}'::jsonb from public.privacy_settings p where p.user_id=a.id and (not p.share_online or not p.share_last_active);
 end if;
 insert into bkcho.imports(source) values('live-tools');
 end if;
end $setup$;
