-- Session rows carry the role of the person who opened the console, so the UI
-- can show it and the audit trail stays accurate after a role change.
alter table private.admin_sessions add column if not exists role text not null default 'admin';

create or replace function public.admin_session_create(
  p_token_hash text, p_actor text default 'admin', p_role text default 'admin', p_ip text default null,
  p_country text default null, p_device text default null, p_ua text default null, p_hours integer default 12
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare row private.admin_sessions;
begin
  insert into private.admin_sessions(token_hash, actor, role, ip, country, device, user_agent, expires_at)
  values (p_token_hash, coalesce(nullif(left(p_actor, 60), ''), 'admin'),
    case when p_role in ('owner', 'admin', 'viewer') then p_role else 'admin' end,
    p_ip, p_country, p_device, left(p_ua, 300),
    now() + make_interval(hours => greatest(1, least(coalesce(p_hours, 12), 24))))
  returning * into row;
  insert into private.admin_audit(actor, action, target, detail, ip)
  values (row.actor, 'admin_login', 'console',
    jsonb_build_object('session', row.id, 'device', p_device, 'role', row.role), p_ip);
  return jsonb_build_object('id', row.id, 'actor', row.actor, 'role', row.role, 'expires_at', row.expires_at);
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
  return jsonb_build_object('valid', true, 'session', row.id, 'actor', row.actor, 'role', row.role,
    'expires_at', row.expires_at, 'last_seen', row.last_seen);
end $$;

revoke execute on function public.admin_session_create(text, text, text, text, text, text, text, integer),
  public.admin_session_check(text, text) from public, anon, authenticated;
grant execute on function public.admin_session_create(text, text, text, text, text, text, text, integer),
  public.admin_session_check(text, text) to service_role;
