-- Phone tab: the account's own call log across every conversation.
-- Mirrors call_history(), but scoped by membership instead of one chat.

create or replace function public.recent_calls(p_limit integer default 40)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(c) order by c.started_at desc), '[]'::jsonb) from (
    select id, conversation_id, caller, callee, kind, status, started_at, answered_at, ended_at,
           greatest(0, coalesce(extract(epoch from (coalesce(ended_at, now()) - coalesce(answered_at, started_at))), 0))::integer as seconds
    from public.calls
    where private.is_member(conversation_id)
    order by started_at desc
    limit least(greatest(coalesce(p_limit, 40), 1), 100)
  ) c;
$$;

revoke all on function public.recent_calls(integer) from public, anon;
grant execute on function public.recent_calls(integer) to authenticated;
