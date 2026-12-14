-- A permanent ledger prevents re-importing deleted accounts on reruns.
create table if not exists bkcho.imports (source text primary key, finished_at timestamptz default now());
create table if not exists bkcho.history (
 viewer uuid not null references bkcho.accounts(id) on delete cascade,
 thread uuid not null, peer uuid references bkcho.accounts(id) on delete cascade,
 title text, sender uuid not null references bkcho.accounts(id) on delete cascade,
 message uuid not null, stamp bigint not null, body text not null, attachment uuid,
 primary key(viewer,message)
);
create index if not exists archive_pages on bkcho.history(viewer,thread,stamp desc,message desc);
create index if not exists history_sender on bkcho.history(sender);
create index if not exists history_peer on bkcho.history(peer);
create table if not exists bkcho.import_files (
 id uuid primary key, owner uuid not null references bkcho.accounts(id) on delete cascade,
 bucket text not null check (bucket in ('avatars','chat-media')), path text not null,
 unique(bucket,path)
);
alter table bkcho.history enable row level security;
alter table bkcho.imports enable row level security;
alter table bkcho.import_files enable row level security;
revoke all on bkcho.history,bkcho.imports,bkcho.import_files from public;

do $restore$
declare
 defaults jsonb := '{"prefs":{},"rooms":{},"dark":false,"haptics":true,"motion":true,"moments":[],"saved":[],"seen":[],"favorites":[],"calls":[],"listened":[],"removedMail":[]}';
begin
 if to_regclass('public.profiles') is null or to_regclass('auth.users') is null then return; end if;
 insert into bkcho.imports(source) values ('supabase-231') on conflict do nothing;
 if not found then return; end if;
 lock table bkcho.accounts in share row exclusive mode;
 if exists(select 1 from public.profiles p join bkcho.accounts a on a.id=p.id) then
   raise exception 'Identity collision, import canceled';
 end if;
 if exists(select 1 from public.profiles p left join auth.users u on u.id=p.id
    where lower(u.email) is distinct from lower(p.username)||'@chat.local' or length(p.username)>24) then
   raise exception 'Unverified identity, import canceled';
 end if;
 -- Never combine identities on the strength of a matching username.
 update bkcho.accounts a set username=left(a.username,20)||'.new'
 where exists(select 1 from public.profiles p where lower(p.username)=a.username);
 delete from bkcho.app_sessions s using bkcho.accounts a where a.id=s.account and a.password is null;
 update bkcho.accounts a set desk=(a.desk-'examples')||jsonb_build_object('rooms','{}'::jsonb,'moments','[]'::jsonb,
  'prefs',coalesce((select jsonb_object_agg(key,value) from jsonb_each(a.desk->'prefs') where key ~ '^[a-f0-9-]{36}$'),'{}'),
  'calls',coalesce((select jsonb_agg(value) from jsonb_array_elements(a.desk->'calls') where value->>'person' ~ '^[a-f0-9-]{36}$'),'[]'),
  'favorites',coalesce((select jsonb_agg(value) from jsonb_array_elements_text(a.desk->'favorites') where value ~ '^[a-f0-9-]{36}$'),'[]'),
  'removedMail','[]'::jsonb,'listened','[]'::jsonb);
 insert into bkcho.accounts(id,name,username,password,pic,bio,created,blocked,desk,reason,banned,until)
 select p.id,left(coalesce(nullif(trim(p.display_name),''),p.username),40),lower(p.username),'supabase:'||lower(p.username),
 '/media/sunset.webp',left(coalesce(p.mood,''),140),floor(extract(epoch from coalesce(p.created_at,now()))*1000),
 coalesce((select jsonb_agg(other_id) from private.blocks where user_id=p.id),'[]'),
 defaults||jsonb_build_object('receipts',coalesce(ps.share_receipts,true),'typing',coalesce(ps.share_typing,true),
 'prefs',coalesce((select jsonb_object_agg(case when c.member_a=p.id then c.member_b else c.member_a end,
 jsonb_build_object('folder','Archived')) from public.chat_preferences cp join public.conversations c on cp.conversation_id=c.id
 where cp.user_id=p.id and cp.archived and c.kind='direct' and p.id in(c.member_a,c.member_b)),'{}'),
 'calls',coalesce((select jsonb_agg(jsonb_build_object('id',id,'person',case when caller=p.id then callee else caller end,
 'type',case when caller=p.id then 'outgoing' when answered_at is null then 'missed' else 'incoming' end,
 'at',floor(extract(epoch from started_at)*1000),'seconds',greatest(0,floor(extract(epoch from ended_at-answered_at)))) order by started_at desc)
 from public.calls where p.id in(caller,callee) and kind='audio'),'[]')),
 b.reason,b.user_id is not null and b.expires_at is null,floor(extract(epoch from b.expires_at)*1000)
 from public.profiles p left join public.privacy_settings ps on ps.user_id=p.id
 left join lateral (select * from private.bans where user_id=p.id and lifted_at is null and (expires_at is null or expires_at>now()) order by expires_at desc nulls first limit 1) b on true;

 insert into bkcho.import_files
 select gen_random_uuid(),p.id,'avatars',p.avatar_url from public.profiles p join storage.objects o
 on o.bucket_id='avatars' and o.name=p.avatar_url and o.owner_id=p.id::text
 union all
 select gen_random_uuid(),m.user_id,'chat-media',m.media_url from public.messages m join storage.objects o
 on o.bucket_id='chat-media' and o.name=m.media_url and o.owner_id=m.user_id::text where m.kind='message' and m.media_kind='image'
 on conflict do nothing;

 create temporary table restore_threads on commit drop as
 select c.id, v.viewer,case when v.viewer=c.member_a then c.member_b else c.member_a end peer,
 null::text title,greatest(cp.cleared_before,cp.hidden_at,'-infinity'::timestamptz) cutoff
 from public.conversations c cross join lateral(values(c.member_a),(c.member_b))v(viewer)
 left join public.chat_preferences cp on cp.user_id=v.viewer and cp.conversation_id=c.id where c.kind='direct'
 union all
 select c.id,cm.user_id,null,coalesce(nullif(c.title,''),'Group chat'),greatest(cp.cleared_before,cp.hidden_at,cm.joined_at - interval '1 microsecond')
 from public.conversations c join public.conversation_members cm on cm.conversation_id=c.id
 left join public.chat_preferences cp on cp.user_id=cm.user_id and cp.conversation_id=c.id where c.kind='group';

 insert into bkcho.history
 select t.viewer,t.id,t.peer,t.title,m.user_id,m.id,floor(extract(epoch from m.created_at)*1000),
 coalesce(nullif(m.content,''),case when m.media_kind='image' then 'Photo' else 'Message' end),f.id
 from restore_threads t join public.messages m on m.conversation_id=t.id and m.created_at>t.cutoff
 left join bkcho.import_files f on f.bucket='chat-media' and f.path=m.media_url and f.owner=m.user_id
 where m.kind in ('message','miss','sticker') and not coalesce(m.per_recipient,false)
 and not exists(select 1 from private.message_tombstones x where x.id=m.id)
 and not exists(select 1 from private.deleted_messages x where x.message_id=m.id)
 and (t.peer is null or m.user_id in(t.viewer,t.peer));

 insert into bkcho.history(viewer,thread,title,sender,message,stamp,body)
 select dm.user_id,d.duo_id,'Duo · Earlier messages',d.sender_id,d.id,floor(extract(epoch from d.created_at)*1000),d.body
 from private.duo_messages d join private.duo_members dm on dm.duo_id=d.duo_id
 where exists(select 1 from private.duo_members s where s.duo_id=d.duo_id and s.user_id=d.sender_id)
 and not exists(select 1 from private.message_tombstones x where x.id=d.id);

 -- Keep live room payloads small. Per-viewer history stays indexed and paginated.
 insert into bkcho.conversations(a,b,changed,room)
 select c.member_a,c.member_b,m.last_at,
 '{"typing":{},"drawing":[],"vanish":false,"bond":{"active":false,"xp":0,"miss":0,"streak":0,"mood":{},"goals":[],"memories":[],"answers":{}}}'::jsonb
 || jsonb_build_object('history',c.id,'letters',m.letters,'reads',jsonb_build_object(c.member_a,m.last_at,c.member_b,m.last_at),
 'cleared',jsonb_build_object(c.member_a,case when isfinite(t.cutoff) then floor(extract(epoch from t.cutoff)*1000) else 0 end,
 c.member_b,case when isfinite(u.cutoff) then floor(extract(epoch from u.cutoff)*1000) else 0 end))
 from (select id,least(member_a,member_b) member_a,greatest(member_a,member_b) member_b from public.conversations where kind='direct') c
 join restore_threads t on t.id=c.id and t.viewer=c.member_a join restore_threads u on u.id=c.id and u.viewer=c.member_b
 cross join lateral (
 select max(stamp) last_at,jsonb_agg(jsonb_build_object('by',sender,'at',stamp,'text',body,'id',message) order by stamp,message) letters
 from (select distinct message,sender,stamp,body from bkcho.history where thread=c.id order by stamp desc,message desc limit 24) latest
 ) m where m.last_at is not null;
 update bkcho.accounts a set desk=desk||'{"history":true}'::jsonb where exists(select 1 from bkcho.history h where h.viewer=a.id);
end $restore$;
