-- Admin allowlist and closed admin functions.
-- Tables stay closed. Only a signed-in admin can read requests, contacts and chats.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 120),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on table public.admin_users from anon, authenticated, public;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (select 1 from public.admin_users a where a.user_id = auth.uid());
$$;

create or replace function public.admin_whoami()
returns table (email text)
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
    select a.email
    from public.admin_users a
    where a.user_id = auth.uid();
end;
$$;

create or replace function public.admin_list_nanny_requests()
returns table (
  id uuid,
  nanny_id text,
  nanny_name text,
  city text,
  district text,
  mom_name text,
  contact text,
  note text,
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
    select r.id, r.nanny_id, r.nanny_name, r.city, r.district, r.mom_name, r.contact, r.note, r.created_at
    from public.nanny_requests r
    order by r.created_at desc
    limit 200;
end;
$$;

create or replace function public.admin_list_bookings()
returns table (
  id uuid,
  name text,
  contact text,
  city text,
  when_text text,
  note text,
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
    select b.id, b.name, b.contact, b.city, b.when_text, b.note, b.created_at
    from public.bookings b
    order by b.created_at desc
    limit 200;
end;
$$;

create or replace function public.admin_list_nannies()
returns table (
  id text,
  name text,
  city text,
  district text,
  ages text[],
  schedule text[],
  rate integer,
  about text,
  checked boolean,
  contact text,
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
    select n.id, n.name, n.city, n.district, n.ages, n.schedule, n.rate, n.about, n.checked, c.contact, n.created_at
    from public.nannies n
    left join public.nanny_contacts c on c.nanny_id = n.id
    order by n.checked asc, n.created_at desc
    limit 200;
end;
$$;

create or replace function public.admin_set_nanny_checked(p_id text, p_checked boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;
  if p_id is null or char_length(p_id) < 1 or char_length(p_id) > 80 then
    raise exception 'bad nanny id';
  end if;
  update public.nannies
  set checked = coalesce(p_checked, false)
  where id = p_id;
  return found;
end;
$$;

create or replace function public.admin_list_chat_rooms()
returns table (
  room text,
  messages integer,
  last_at timestamptz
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
    select m.room, count(*)::integer, max(m.created_at)
    from public.chat_messages m
    group by m.room
    order by max(m.created_at) desc
    limit 100;
end;
$$;

create or replace function public.admin_list_chat_messages(p_room text)
returns table (
  id text,
  name text,
  body text,
  sent_at bigint,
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
  if p_room is null or p_room !~ '^(MamaChat|MamaKabinet)-[A-Za-z0-9_-]+$' or char_length(p_room) > 64 then
    raise exception 'bad room';
  end if;
  return query
    select m.id, m.name, m.body, m.sent_at, m.created_at
    from public.chat_messages m
    where m.room = p_room
    order by m.sent_at asc
    limit 200;
end;
$$;

create or replace function public.admin_list_visitors()
returns table (
  visitor_key text,
  first_seen timestamptz,
  last_seen timestamptz,
  visits integer,
  events integer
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
      e.visitor_key,
      min(e.created_at),
      max(e.created_at),
      count(*) filter (where e.event in ('visit_new', 'visit_return'))::integer,
      count(*)::integer
    from public.analytics_events e
    group by e.visitor_key
    order by max(e.created_at) desc
    limit 200;
end;
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.admin_whoami() from public;
revoke all on function public.admin_list_nanny_requests() from public;
revoke all on function public.admin_list_bookings() from public;
revoke all on function public.admin_list_nannies() from public;
revoke all on function public.admin_set_nanny_checked(text, boolean) from public;
revoke all on function public.admin_list_chat_rooms() from public;
revoke all on function public.admin_list_chat_messages(text) from public;
revoke all on function public.admin_list_visitors() from public;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_whoami() to authenticated;
grant execute on function public.admin_list_nanny_requests() to authenticated;
grant execute on function public.admin_list_bookings() to authenticated;
grant execute on function public.admin_list_nannies() to authenticated;
grant execute on function public.admin_set_nanny_checked(text, boolean) to authenticated;
grant execute on function public.admin_list_chat_rooms() to authenticated;
grant execute on function public.admin_list_chat_messages(text) to authenticated;
grant execute on function public.admin_list_visitors() to authenticated;
