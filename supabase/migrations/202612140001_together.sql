-- Together is additive. No changes to legacy conversations or their policies.
create table private.duos(
 id uuid primary key default gen_random_uuid(), pace int not null default 0 check(pace between 0 and 3),
 created_at timestamptz not null default now(), rev bigint not null default 0,
 coins int not null default 20 check(coins>=0), xp int not null default 0, pet text not null default 'Mochi',
 fed timestamptz, played timestamptz, hugged timestamptz, gear text[] not null default '{}',wear text not null default '',
 game text not null default '', board text not null default repeat('.',16), turn int not null default 1,
 stars int not null default 15, winner int not null default 0, round_id uuid not null default gen_random_uuid());
create table private.duo_members(
 user_id uuid primary key references public.profiles(id) on delete cascade, duo_id uuid not null references private.duos on delete cascade,
 seat int not null check(seat in (1,2)), last_read_at timestamptz, wins int default 0 not null,unique(duo_id,seat));
create table private.duo_invites(code_hash bytea primary key,duo_id uuid unique not null references private.duos on delete cascade,expires_at timestamptz not null,used_at timestamptz);
create table private.duo_messages(id uuid primary key,duo_id uuid not null references private.duos on delete cascade,sender_id uuid not null,body text not null check(length(body) between 1 and 2000),reply_to uuid references private.duo_messages,created_at timestamptz not null default clock_timestamp());
create index on private.duo_messages(duo_id,created_at desc);
create table private.duo_reactions(message_id uuid references private.duo_messages on delete cascade,user_id uuid,emoji text not null,primary key(message_id,user_id));
create table private.duo_pulses(id uuid primary key default gen_random_uuid(),duo_id uuid not null references private.duos on delete cascade,sender_id uuid not null,created_at timestamptz not null default clock_timestamp());
create index on private.duo_pulses(duo_id,created_at desc);
create table private.duo_notes(id uuid primary key default gen_random_uuid(),duo_id uuid not null references private.duos on delete cascade,author_id uuid not null,body text not null check(length(body) between 1 and 600),color int not null check(color between 0 and 3),pinned bool not null default false,updated_at timestamptz not null default clock_timestamp());
create index on private.duo_notes(duo_id);
do $$ declare t text;begin
 foreach t in array array['duos','duo_members','duo_invites','duo_messages','duo_reactions','duo_pulses','duo_notes'] loop
 execute format('alter table private.%I enable row level security',t);
 execute format('revoke all on private.%I from public,authenticated,anon',t);
 end loop;
end$$;
-- Only this member's channel is reachable. No persisted broadcast of chat bodies.
create function private.duo_topic() returns text language sql stable security definer set search_path='' as $$
 select 'duo:'||m.duo_id from private.duo_members m where user_id=auth.uid() and not private.is_banned(auth.uid())
 and not exists(select from private.duo_members p where p.duo_id=m.duo_id and p.user_id<>m.user_id and private.blocked(m.user_id,p.user_id))
$$;
revoke all on function private.duo_topic() from public,anon;
grant execute on function private.duo_topic() to authenticated;
create policy duo_read on realtime.messages for select to authenticated using(extension='broadcast' and topic=(select private.duo_topic()));
create policy duo_signal on realtime.messages for insert to authenticated with check(extension='broadcast' and topic=(select private.duo_topic()));
create function private.duo_action(op text, p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); d uuid; me int; partner uuid; r private.duos; code text; body text:=btrim(p->>'body');
 item text:=p->>'item'; n int; a int; b int; step int; mark text; win int:=0; mid uuid; result jsonb;
begin
 if u is null or private.is_banned(u) or not exists(select from public.profiles where id=u) then raise exception 'Sign in to continue.'; end if;
 if op in ('invite','join','leave') then perform pg_advisory_xact_lock(hashtextextended(u::text,0));end if;
 select duo_id,seat into d,me from private.duo_members where user_id=u;
 if op='invite' and d is null then
  insert into private.duos default values returning id into d;
  me:=1;insert into private.duo_members(user_id,duo_id,seat) values(u,d,1);
 elsif op='join' then
  if d is not null then raise exception 'Leave your current space first.';end if;
  select duo_id into d from private.duo_invites where code_hash=sha256(convert_to(upper(btrim(p->>'code')),'UTF8')) and expires_at>now() and used_at is null;
  if d is null then raise exception 'Invalid or expired invite.';end if;
 end if;
 if d is null then return jsonb_build_object('id',null);end if;
 if op='state' then select * into r from private.duos where id=d;
 else select * into r from private.duos where id=d for update;end if;
 if not found then return jsonb_build_object('id',null);end if;
 select user_id into partner from private.duo_members where duo_id=d and user_id<>u;
 if op='leave' then
  if (p->>'space')::uuid is distinct from d or (partner is not null and coalesce((p->>'both')::boolean,false)=false) then raise exception 'Confirm deletion of this shared space.';end if;
  delete from private.duos where id=d;
  perform realtime.send('{}'::jsonb,'sync','duo:'||d,true);
  return jsonb_build_object('id',null);
 end if;
 if partner is not null and (private.blocked(u,partner) or private.is_banned(partner)) then raise exception 'Space unavailable.';end if;
 if op='join' then
  update private.duo_invites set used_at=now() where duo_id=d and code_hash=sha256(convert_to(upper(btrim(p->>'code')),'UTF8')) and expires_at>now() and used_at is null;
  if not found or partner is null then raise exception 'Invalid or expired invite.';end if;
  me:=2;insert into private.duo_members(user_id,duo_id,seat) values(u,d,2);
 elsif op='invite' then
  if partner is not null or me<>1 or exists(select from private.duo_invites where duo_id=d and used_at is not null) then raise exception 'Space is full.';end if;
  code:=upper(left(replace(gen_random_uuid()::text,'-',''),12));
  insert into private.duo_invites values(sha256(convert_to(code,'UTF8')),d,now()+interval '15 minutes',null)
  on conflict(duo_id) do update set code_hash=excluded.code_hash,expires_at=excluded.expires_at,used_at=null;
 elsif op='state' then null;
 elsif partner is null then raise exception 'Wait for your partner to join.';
 elsif op='send' then
  mid:=(p->>'reply')::uuid;
  if mid is not null and not exists(select from private.duo_messages where id=mid and duo_id=d) then raise exception 'Unknown reply.'; end if;
  insert into private.duo_messages(id,duo_id,sender_id,body,reply_to) values((p->>'id')::uuid,d,u,body,mid) on conflict(id) do nothing;
 elsif op='react' then
  mid:=(p->>'id')::uuid;
  if not exists(select from private.duo_messages where id=mid and duo_id=d) or item not in ('❤️','😂','🥹','🔥','👍','😘') then raise exception 'Invalid reaction.'; end if;
  delete from private.duo_reactions where message_id=mid and user_id=u and emoji=item;
  if not found then insert into private.duo_reactions values(mid,u,item) on conflict(message_id,user_id) do update set emoji=item;end if;
 elsif op='read' then
  if private.share_activity('receipts') then
   update private.duo_members set last_read_at=(select created_at from private.duo_messages where id=(p->>'id')::uuid and duo_id=d and sender_id=partner) where user_id=u;
  end if;
 elsif op='pace' then update private.duos set pace=(p->>'n')::int where id=d;
 elsif op='pulse' then
  if exists(select from private.duo_pulses where duo_id=d and sender_id=u and created_at>clock_timestamp()-interval '2 seconds') then raise exception 'Give it a second.'; end if;
  insert into private.duo_pulses(duo_id,sender_id) values(d,u);
 elsif op='note' then
  if (select count(*) from private.duo_notes where duo_id=d)>=100 then raise exception 'Your board is full.';end if;
  insert into private.duo_notes(duo_id,author_id,body,color) values(d,u,body,(p->>'n')::int);
 elsif op='pin' then update private.duo_notes set pinned=not pinned where duo_id=d and id=(p->>'id')::uuid;
 elsif op='remove' then delete from private.duo_notes where duo_id=d and id=(p->>'id')::uuid;
 elsif op='name' and length(body) between 1 and 18 then update private.duos set pet=body where id=d;
 elsif op='care' and item in ('fed','played','hugged') then
  if (case item when 'fed' then r.fed when 'played' then r.played else r.hugged end)>clock_timestamp()-interval '1 minute' then raise exception 'Ready again in a minute.';end if;
  update private.duos set coins=coins+2,xp=xp+5,fed=case when item='fed' then clock_timestamp() else fed end,
  played=case when item='played' then clock_timestamp() else played end,hugged=case when item='hugged' then clock_timestamp() else hugged end where id=d;
 elsif op='wear' and item in ('','bow','crown','bloom') then
  n:=case item when 'bow' then 10 when 'crown' then 40 when 'bloom' then 20 else 0 end;
  if item=any(r.gear) or item='' then n:=0;end if;
  if r.coins<n then raise exception 'Play a round to earn more stars.';end if;
  update private.duos set wear=item,coins=coins-n,gear=case when n>0 then array_append(gear,item) else gear end where id=d;
 elsif op='start' and item in ('line','lights') then
  if r.game<>'' and r.winner=0 then raise exception 'Finish the current round first.';end if;
  update private.duos set game=item,board=repeat('.',16),stars=15,winner=0,turn=me,round_id=gen_random_uuid() where id=d;
 elsif op='move' and r.turn=me and r.winner=0 and r.game<>'' and r.round_id=(p->>'round')::uuid and r.board=p->>'board' and r.stars=(p->>'stars')::int then
  n:=(p->>'n')::int;
  if n is null then raise exception 'Invalid move.';end if;
  if r.game='line' then
   if n<0 or n>15 or substr(r.board,n+1,1)<>'.' then raise exception 'Pick an empty tile.';end if;
   mark:=me::text;r.board:=overlay(r.board placing mark from n+1 for 1);
   for a in 0..15 loop
    foreach step in array array[1,4,5,3] loop
     if a+2*step<=15 and (step=4 or (step in (1,5) and a%4<=1) or (step=3 and a%4>=2))
      and substr(r.board,a+1,1)=mark and substr(r.board,a+step+1,1)=mark and substr(r.board,a+2*step+1,1)=mark then win:=me;end if;
    end loop;
   end loop;
   if win=0 and strpos(r.board,'.')=0 then win:=3;end if;
  else
   if n<1 or n>least(3,r.stars) then raise exception 'Take one to three lights.';end if;
   r.stars:=r.stars-n;if r.stars=0 then win:=3-me;end if;
  end if;
  update private.duos set board=r.board,stars=r.stars,turn=3-me,winner=win,coins=coins+case when win>0 then 10 else 0 end where id=d;
  if win in (1,2) then update private.duo_members set wins=wins+1 where duo_id=d and seat=win;end if;
 else raise exception 'That move is unavailable. Refresh and try again.'; end if;
 if op<>'state' then
  update private.duos set rev=rev+1 where id=d returning * into r;
  perform realtime.send('{}'::jsonb,'sync','duo:'||d,true);
 end if;
 select to_jsonb(r)||jsonb_build_object('code',code,'seat',me,'typing',private.share_activity('typing'),'receipts',private.share_activity('receipts'),
 'members',(select jsonb_agg(jsonb_build_object('id',m.user_id,'seat',m.seat,'name',coalesce(nullif(f.display_name,''),f.username),'wins',m.wins,'read',m.last_read_at) order by seat) from private.duo_members m join public.profiles f on f.id=m.user_id where m.duo_id=d),
 'today',(select count(*) from private.duo_pulses where duo_id=d and created_at>=date_trunc('day',now(),'UTC')),
 'total',(select count(*) from private.duo_pulses where duo_id=d),
 'lastPulse',(select to_jsonb(h) from private.duo_pulses h where duo_id=d order by created_at desc limit 1),
 'notes',coalesce((select jsonb_agg(t order by pinned desc,updated_at desc) from private.duo_notes t where duo_id=d),'[]'),
 'messages',coalesce((select jsonb_agg(to_jsonb(v)||jsonb_build_object('reactions',coalesce((select jsonb_agg(emoji) from private.duo_reactions where message_id=v.id),'[]'),'quote',(select left(body2.body,120) from private.duo_messages body2 where body2.id=v.reply_to)) order by v.created_at)
 from (select * from private.duo_messages where duo_id=d and created_at<coalesce((p->>'before')::timestamptz,'infinity'::timestamptz) order by created_at desc limit 50) v),'[]')) into result;
 return result;
end$$;
revoke all on function private.duo_action(text,jsonb) from public,anon;
grant execute on function private.duo_action(text,jsonb) to authenticated;
create function public.together(op text,p jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$
 select private.duo_action(op,p)
$$;
revoke all on function public.together(text,jsonb) from public,anon;
grant execute on function public.together(text,jsonb) to authenticated;
notify pgrst,'reload schema';
