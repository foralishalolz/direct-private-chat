-- Friends are scoped to an existing direct conversation. No invite, public feed or global pair.
create table private.glass_spaces (
 id uuid primary key references public.conversations on delete cascade,
 rev bigint not null default 0, state jsonb not null default '{"pet":"Mochi","xp":0,"coins":20,"gear":[],"wear":"","notes":[],"total":0,"today":0,"pace":0,"games":{},"matches":[]}'::jsonb
);
create table private.glass_choices (
 room uuid references private.glass_spaces on delete cascade, voter uuid references public.profiles on delete cascade, card text, liked boolean not null, primary key(room,voter,card)
);
create table private.glass_counts (
 person uuid references public.profiles on delete cascade, day date default (now() at time zone 'UTC')::date, action text, n int not null default 1,primary key(person,day,action)
);
create table private.glass_reports (
 id uuid primary key default gen_random_uuid(), reporter uuid references public.profiles on delete set null,
 subject uuid references public.profiles on delete set null, detail text not null, opened timestamptz not null default now(), decision text, reviewer uuid, closed timestamptz
);
create index glass_reporter on private.glass_reports(reporter,opened);
create index glass_daily on private.glass_counts(day);
do $$declare t text;begin foreach t in array array['glass_spaces','glass_choices','glass_counts','glass_reports'] loop
 execute format('alter table private.%I enable row level security',t);
 execute format('revoke all on private.%I from anon,authenticated,public',t);
end loop;end$$;
create function private.glass_allowed(cid uuid,who uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.conversations where id=cid and kind='direct' and who in(member_a,member_b)
 and not private.blocked(member_a,member_b) and not private.is_banned(member_a) and not private.is_banned(member_b))
$$;
revoke all on function private.glass_allowed(uuid,uuid) from public,anon,authenticated;
create function private.glass_topic(t text) returns boolean language sql stable security definer set search_path='' as $$
 select case when t ~ '^glass:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then private.glass_allowed(substr(t,7)::uuid,auth.uid()) else false end
$$;
revoke all on function private.glass_topic(text) from public,anon;
grant execute on function private.glass_topic(text) to authenticated;
create policy glass_receive on realtime.messages for select to authenticated using (extension='broadcast' and private.glass_topic(topic));
create policy glass_draft on realtime.messages for insert to authenticated with check (extension='broadcast' and private.glass_topic(topic) and private.share_activity('typing'));
create function private.glass_count(who uuid,op text) returns void language sql security definer set search_path='' as $$
 insert into private.glass_counts as z(person,action) values(who,op) on conflict(person,day,action) do update set n=z.n+1
$$;
revoke all on function private.glass_count(uuid,text) from public,anon,authenticated;
create function private.glass_action(op text,cid uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c public.conversations; other uuid; s jsonb; x jsonb; item text:=p->>'item'; body text:=btrim(p->>'body'); price int; k text; stamp timestamptz:=clock_timestamp(); v bigint; today text:=(now() at time zone 'UTC')::date::text;
begin
 if u is null or private.is_banned(u) or not exists(select from public.profiles where id=u) then raise exception 'Sign in to continue.';end if;
 if op='blocks' then return coalesce((select jsonb_agg(jsonb_build_object('id',b.other_id,'username',a.username)) from private.blocks b join public.profiles a on a.id=b.other_id where b.user_id=u),'[]');end if;
 if op in ('review','resolve') then
  if not exists(select from private.admin_users where user_id=u and role in('admin','owner')) then raise exception 'Sign in with your named staff account first.';end if;
  if op='resolve' then
   if body is null or length(body) not between 3 and 300 then raise exception 'Enter a decision.';end if;
   update private.glass_reports set reviewer=u,decision=body,closed=stamp where id=(p->>'id')::uuid and closed is null;
   if not found then raise exception 'Already resolved.';end if;
  end if;
  return jsonb_build_object(
  'reports',coalesce((select jsonb_agg(t) from (select r.id,r.detail,r.opened,r.closed,r.decision,a.username as subject,b.username as reviewer from private.glass_reports r left join public.profiles a on a.id=r.subject left join public.profiles b on b.id=r.reviewer order by r.closed nulls first,r.opened desc limit 100)t),'[]'),
  'activity',coalesce((select jsonb_agg(t) from (select day,action,sum(n)::int as actions,count(distinct person)::int as people from private.glass_counts where day>=current_date-29 group by day,action order by day desc)t),'[]'),
  'people',coalesce((select jsonb_agg(t) from (select a.username,count(distinct z.day) as days,sum(z.n) as actions,max(z.day) as last_day, sum(z.n) filter(where z.action='round') as rounds,sum(z.n) filter(where z.action='care') as care from private.glass_counts z join public.profiles a on a.id=z.person where z.day>=current_date-29 group by a.username order by actions desc limit 100)t),'[]'),
  'hours',(select jsonb_agg(t) from (select extract(hour from created_at at time zone 'UTC')::int as hour,count(*) as volume from public.messages where created_at>now()-interval '7 days' group by 1 order by 1)t),
  'active',(select count(distinct user_id) from public.messages where created_at>now()-interval '7 days'),
  'returning',(select count(*) from (select user_id from public.messages where created_at>now()-interval '7 days' group by user_id having count(distinct (created_at at time zone 'UTC')::date)>1)t));
 end if;
 select * into c from public.conversations where id=cid;
 if not found or c.kind<>'direct' or u not in(c.member_a,c.member_b) or c.member_a is null or c.member_b is null then raise exception 'Direct chat unavailable.';end if;
 other:=case when u=c.member_a then c.member_b else c.member_a end;
 if op='report' then
 if body is null or length(body) not between 4 and 500 then raise exception 'Describe the problem.';end if;
 if exists(select from private.glass_reports where reporter=u and opened>stamp-interval '1 minute') then raise exception 'Please wait a minute.';end if;
 insert into private.glass_reports(reporter,subject,detail) values(u,other,body);return 'true';
 end if;
 if not private.glass_allowed(cid,u) then raise exception 'Chat unavailable.';end if;
 if op='recap' then
 return (with m as(select user_id,created_at,media_kind,kind,content,reply_to,lag(created_at) over(order by created_at,id) as prev from public.messages where conversation_id=cid and created_at>greatest(private.visible_after(cid),now()-interval '30 days') and kind<>'instant'),
 summary as(select user_id,count(*) as messages,count(*) filter(where prev is null or created_at-prev>interval '6 hours') as starts,count(*) filter(where reply_to is not null) as replies,count(*) filter(where media_kind is not null) as media,count(*) filter(where kind='miss' or content ~ '[❤💕💗💖💞💘💓🫶]') as hearts from m group by user_id)
 select jsonb_build_object('people',coalesce((select jsonb_agg(summary) from summary),'[]'),'days',(select count(distinct (created_at at time zone 'UTC')::date) from m),'calls',(select count(*) from public.calls where conversation_id=cid and answered_at>greatest(private.visible_after(cid),now()-interval '30 days'))));
 end if;
 insert into private.glass_spaces(id) values(cid) on conflict do nothing;
 if op='state' then select state,rev into s,v from private.glass_spaces where id=cid;
 else select state,rev into s,v from private.glass_spaces where id=cid for update;end if;
 if op='state' then null;
 elsif op='care' and item in('fed','played','hugged') then
 if (s->>item)::timestamptz>stamp-interval '60 seconds' then raise exception 'Ready in a minute.';end if;
 s:=s||jsonb_build_object(item,stamp,'coins',(s->>'coins')::int+2,'xp',(s->>'xp')::int+5);
 elsif op='wear' and item in('','bow','crown','bloom') then
 price:=case item when 'bow' then 10 when 'crown' then 40 when 'bloom' then 20 else 0 end;
 if (s->'gear')?item then price:=0;end if;
 if (s->>'coins')::int<price then raise exception 'Earn more stars by playing or caring for your pet.';end if;
 if price>0 then s:=jsonb_set(s,'{gear}',(s->'gear')||to_jsonb(item));end if;
 s:=s||jsonb_build_object('wear',item,'coins',(s->>'coins')::int-price);
 elsif op='name' and length(body) between 1 and 18 then s:=s||jsonb_build_object('pet',body);
 elsif op='note' and length(body) between 1 and 600 and (p->>'n')::int between 0 and 3 then
 if jsonb_array_length(s->'notes')>=60 then raise exception 'Your board is full.';end if;
 s:=jsonb_set(s,'{notes}',jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'author_id',u,'body',body,'color',(p->>'n')::int,'pinned',false))||(s->'notes'));
 elsif op in ('remove','pin') then
 select coalesce(jsonb_agg(case when op='pin' and j->>'id'=p->>'id' then j||jsonb_build_object('pinned',not(j->>'pinned')::boolean) else j end order by pos),'[]') into x from jsonb_array_elements(s->'notes') with ordinality as t(j,pos) where op<>'remove' or j->>'id'<>p->>'id';s:=jsonb_set(s,'{notes}',x);
 elsif op='pace' and c.couple_a and c.couple_b and (p->>'n')::int between 0 and 3 then s:=s||jsonb_build_object('pace',(p->>'n')::int);
 elsif op='pulse' then
 if (s->'lastPulse'->>'at')::timestamptz>stamp-interval '2 seconds' then raise exception 'Give it a second.';end if;
 s:=s||jsonb_build_object('lastPulse',jsonb_build_object('id',gen_random_uuid(),'sender_id',u,'at',stamp),'total',(s->>'total')::int+1,'today',case when s->>'day'=today then (s->>'today')::int+1 else 1 end,'day',today);
 elsif op='date' and length(body) between 1 and 50 and (p->>'at')::timestamptz between stamp and stamp+interval '10 years' then s:=s||jsonb_build_object('date',jsonb_build_object('label',body,'at',p->>'at'));
 elsif op='clear_date' then s:=s-'date';
 elsif op='pick' and item ~ '^(date|late)[0-9]$' and jsonb_typeof(p->'yes')='boolean' then
 if item like 'late%' and not(c.couple_a and c.couple_b) then raise exception 'Both people must opt into couple mode.';end if;
 insert into private.glass_choices values(cid,u,item,(p->>'yes')::boolean) on conflict(room,voter,card) do update set liked=excluded.liked;
 s:=s||jsonb_build_object('matches',coalesce((select jsonb_agg(card) from(select card from private.glass_choices where room=cid and liked group by card having count(*)=2)t),'[]'));
 elsif op='watch' then
 if length(body) not between 1 and 1300 or body is null or body !~ '^https://[a-zA-Z0-9.-]+/' then raise exception 'Use a public HTTPS link.';end if;
 s:=s||jsonb_build_object('film',jsonb_build_object('url',body,'pos',0,'playing',false,'stamp',stamp));
 elsif op='seek' and s->'film'->>'url'=p->>'url' and (p->>'pos')::numeric between 0 and 86400 and jsonb_typeof(p->'playing')='boolean' then
 s:=jsonb_set(s,'{film}',(s->'film')||jsonb_build_object('stamp',stamp,'pos',(p->>'pos')::numeric,'playing',p->'playing'));
 elsif op='stop' then s:=s-'film';
 else raise exception 'Choose an available action.';end if;
 if op<>'state' then
 update private.glass_spaces set state=s,rev=rev+1 where id=cid returning rev into v;
 if op in('care','note','date','watch','pulse') then perform private.glass_count(u,op);end if;
 perform realtime.send('{}','sync','glass:'||cid,true);
 end if;
 if not(c.couple_a and c.couple_b) then s:=s-'pace'||jsonb_build_object('matches',coalesce((select jsonb_agg(z) from jsonb_array_elements_text(s->'matches') z where z like 'date%'),'[]'));end if;
 return s||jsonb_build_object('id',cid,'rev',v,'server',stamp,'today',case when s->>'day'=today then (s->>'today')::int else 0 end,'couple',c.couple_a and c.couple_b,'mine',coalesce((select jsonb_object_agg(card,liked) from private.glass_choices where room=cid and voter=u),'{}'));
end $$;
revoke all on function private.glass_action(text,uuid,jsonb) from public,anon;
grant execute on function private.glass_action(text,uuid,jsonb) to authenticated;
create function public.glass(op text,cid uuid default null,p jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.glass_action(op,cid,p)$$;
revoke all on function public.glass(text,uuid,jsonb) from public,anon;
grant execute on function public.glass(text,uuid,jsonb) to authenticated;
-- Board state is written only after validation in the edge runtime. Compare-and-swap prevents replay.
create function public.glass_board(who uuid,cid uuid,game text,prior jsonb default null,board jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.conversations; s jsonb;bonus int:=0;
begin
 if not private.glass_allowed(cid,who) or game not in('chess','ludo','grid','flip','four','boxes','light','line') then raise exception 'Unavailable';end if;
 select * into c from public.conversations where id=cid;
 insert into private.glass_spaces(id) values(cid) on conflict do nothing;
 select state into s from private.glass_spaces where id=cid for update;
 if board is null then return jsonb_build_object('players',jsonb_build_array(who,case when c.member_a=who then c.member_b else c.member_a end),'match',s->'games'->game);end if;
 if coalesce(s->'games'->game,'null')<>coalesce(prior,'null') then raise exception 'Board changed';end if;
 if board->>'status'='finished' and prior->>'status'='live' and board->>'note' is distinct from 'Resigned' then
 bonus:=10;perform private.glass_count(c.member_a,'round');perform private.glass_count(c.member_b,'round');
 if board->>'winner' is not null then
 s:=s||jsonb_build_object('wins',coalesce(s->'wins','{}')||jsonb_build_object(board->>'winner',coalesce((s->'wins'->>(board->>'winner'))::int,0)+1));end if;
 end if;
 update private.glass_spaces set state=jsonb_set(s,array['games',game],board)||jsonb_build_object('coins',(s->>'coins')::int+bonus),rev=rev+1 where id=cid;
 perform realtime.send('{}','sync','glass:'||cid,true);return 'true';
end$$;
revoke all on function public.glass_board(uuid,uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.glass_board(uuid,uuid,text,jsonb,jsonb) to service_role;
-- Keep profile handles consistent with the app's username@chat.local login identity.
create function private.glass_handle() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.email like '%@chat.local' and new.email is distinct from old.email and new.email ~ '^[a-z0-9][a-z0-9_]{2,23}@chat[.]local$' then
 update public.profiles set username=split_part(new.email,'@',1) where id=new.id;
 end if;return new;
end$$;
revoke all on function private.glass_handle() from public,anon,authenticated;
create trigger glass_handle_sync after update of email on auth.users for each row execute function private.glass_handle();
create function public.glass_cleanup_list(who uuid) returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(t),'[]') from (select bucket_id,name from storage.objects where owner_id=who::text and bucket_id in ('avatars','chat-media','story-media','stickers') limit 100)t
$$;
revoke all on function public.glass_cleanup_list(uuid) from public,anon,authenticated;
grant execute on function public.glass_cleanup_list(uuid) to service_role;
notify pgrst,'reload schema';
