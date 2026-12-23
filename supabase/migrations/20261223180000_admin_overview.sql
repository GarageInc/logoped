-- Human overview for the team admin. Still closed to ordinary visitors.

create or replace function public.admin_overview()
returns table (
  nanny_requests integer,
  bookings integer,
  nannies_waiting integer,
  nannies_checked integer,
  chat_rooms integer,
  visitors integer,
  visitors_new integer,
  visitors_return integer,
  call_joins integer,
  call_drops integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;
  return query
    select
      (select count(*)::integer from public.nanny_requests),
      (select count(*)::integer from public.bookings),
      (select count(*)::integer from public.nannies where checked = false),
      (select count(*)::integer from public.nannies where checked = true),
      (select count(distinct room)::integer from public.chat_messages),
      (select count(distinct visitor_key)::integer from public.analytics_events),
      (select count(*)::integer from public.analytics_events where event = 'visit_new'),
      (select count(*)::integer from public.analytics_events where event = 'visit_return'),
      (select count(*)::integer from public.analytics_events where event = 'call_join'),
      (select count(*)::integer from public.analytics_events where event = 'call_drop');
end;
$$;

create or replace function public.admin_list_events()
returns table (
  event text,
  visitor_key text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;
  return query
    select e.event, e.visitor_key, e.created_at
    from public.analytics_events e
    order by e.created_at desc
    limit 80;
end;
$$;

revoke all on function public.admin_overview() from public;
revoke all on function public.admin_list_events() from public;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_list_events() to authenticated;
