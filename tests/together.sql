-- Run only as an integration test. The test creates temporary identities and rolls back.
begin;
do $test$
declare x uuid:=gen_random_uuid(); y uuid:=gen_random_uuid(); z uuid:=gen_random_uuid();v jsonb;k text; m uuid:=gen_random_uuid();
begin
insert into auth.users(id,email) select i,'qaduo'||left(replace(i::text,'-',''),14)||'@chat.local' from unnest(array[x,y,z]) as i;
perform set_config('request.jwt.claim.sub',x::text,true);
v:=public.together('invite');k:=v->>'code';
perform set_config('request.jwt.claim.sub',y::text,true);
v:=public.together('join',jsonb_build_object('code',k));
if jsonb_array_length(v->'members')<>2 then raise exception 'join failed';end if;
v:=public.together('send',jsonb_build_object('body','test','id',m));
perform set_config('request.jwt.claim.sub',z::text,true);
if public.together('state')->>'id' is not null then raise exception 'isolation failed';end if;
begin
perform public.together('join',jsonb_build_object('code',k));
raise exception 'invite reusable';
exception when others then if sqlerrm<>'Invalid or expired invite.' then raise;end if;
end;
perform set_config('request.jwt.claim.sub',x::text,true);
if public.together('state')->'messages'->0->>'body' is distinct from 'test' then raise exception 'sync failed';end if;
v:=public.together('react',jsonb_build_object('id',m,'item','❤️'));
v:=public.together('note','{"n":0,"body":"temporary"}');
v:=public.together('start','{"item":"line"}');
v:=public.together('move',jsonb_build_object('round',v->>'round_id','stars',15,'board',v->>'board','n',0));
if v->>'turn'<>'2' then raise exception 'turn failed';end if;
end $test$;
rollback;
