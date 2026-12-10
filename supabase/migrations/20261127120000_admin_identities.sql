-- Named console administrators. The break-glass password still works, but a
-- signed-in BitchAt account listed here can open the console without it.
create table if not exists private.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text,
  role text not null default 'admin' check (role in ('owner', 'admin', 'viewer')),
  note text,
  created_at timestamptz not null default now(),
  created_by text
);
alter table private.admin_users enable row level security;
revoke all on private.admin_users from public, anon, authenticated;
grant all on private.admin_users to service_role;

create or replace function public.admin_identity(p_user uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object('admin', true, 'user_id', a.user_id, 'username', coalesce(p.username, a.username),
    'role', a.role, 'since', a.created_at)
  from private.admin_users a
  left join public.profiles p on p.id = a.user_id
  where a.user_id = p_user;
$$;

create or replace function public.admin_console_users()
returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', a.user_id, 'username', coalesce(p.username, a.username), 'role', a.role,
    'created_at', a.created_at, 'last_seen', s.last_seen
  ) order by a.role, a.created_at), '[]'::jsonb)
  from private.admin_users a
  left join public.profiles p on p.id = a.user_id
  left join lateral (
    select max(last_seen) as last_seen from private.admin_sessions
     where actor = coalesce(p.username, a.username) and revoked_at is null
  ) s on true;
$$;

-- Sessions now record who opened the console.
drop function if exists public.admin_session_create(text, text, text, text, text, integer);

create or replace function public.admin_session_create(
  p_token_hash text, p_actor text default 'admin', p_role text default 'admin', p_ip text default null,
  p_country text default null, p_device text default null, p_ua text default null, p_hours integer default 12
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare row private.admin_sessions;
begin
  insert into private.admin_sessions(token_hash, actor, ip, country, device, user_agent, expires_at)
  values (p_token_hash, coalesce(nullif(left(p_actor, 60), ''), 'admin'), p_ip, p_country, p_device, left(p_ua, 300),
    now() + make_interval(hours => greatest(1, least(coalesce(p_hours, 12), 24))))
  returning * into row;
  insert into private.admin_audit(actor, action, target, detail, ip)
  values (row.actor, 'admin_login', 'console',
    jsonb_build_object('session', row.id, 'device', p_device, 'role', p_role), p_ip);
  return jsonb_build_object('id', row.id, 'actor', row.actor, 'expires_at', row.expires_at);
end $$;

create or replace function public.admin_session_check(p_token_hash text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare row private.admin_sessions;
begin
  select * into row from private.admin_sessions
   where token_hash = p_token_hash and revoked_at is null and expires_at > now() limit 1;
  if row.id is null then return jsonb_build_object('valid', false); end if;
  update private.admin_sessions set last_seen = now(), ip = coalesce(p_ip, ip),
    expires_at = least(greatest(expires_at, now() + interval '30 minutes'), created_at + interval '12 hours')
   where id = row.id;
  return jsonb_build_object('valid', true, 'session', row.id, 'actor', row.actor,
    'expires_at', row.expires_at, 'last_seen', row.last_seen);
end $$;

revoke execute on function public.admin_identity(uuid), public.admin_console_users(),
  public.admin_session_create(text, text, text, text, text, text, text, integer),
  public.admin_session_check(text, text) from public, anon, authenticated;
grant execute on function public.admin_identity(uuid), public.admin_console_users(),
  public.admin_session_create(text, text, text, text, text, text, text, integer),
  public.admin_session_check(text, text) to service_role;

insert into private.admin_users(user_id, username, role, note, created_by)
select id, username, 'owner', 'Site owner', 'setup'
from public.profiles where lower(username) = 'soeren'
on conflict (user_id) do update set username = excluded.username, role = 'owner';
