-- Wider city fields, lesson chat rooms, and visit analytics.
-- Tables stay closed. The site still talks only through functions.

alter table public.nannies add column if not exists city text not null default 'Казань';
alter table public.nanny_requests add column if not exists city text not null default 'Казань';
alter table public.bookings add column if not exists city text not null default 'Казань';

alter table public.nannies drop constraint if exists nannies_district_check;
alter table public.nannies drop constraint if exists nannies_city_len;
alter table public.nannies drop constraint if exists nannies_district_len;
alter table public.nannies
  add constraint nannies_city_len check (char_length(city) between 1 and 80);
alter table public.nannies
  add constraint nannies_district_len check (char_length(district) between 1 and 40);

alter table public.nanny_requests drop constraint if exists nanny_requests_city_len;
alter table public.nanny_requests
  add constraint nanny_requests_city_len check (char_length(city) between 1 and 80);

alter table public.bookings drop constraint if exists bookings_city_len;
alter table public.bookings
  add constraint bookings_city_len check (char_length(city) between 1 and 80);

alter table public.chat_messages drop constraint if exists chat_messages_room_check;
alter table public.chat_messages
  add constraint chat_messages_room_check
  check (room ~ '^(MamaChat|MamaKabinet)-[A-Za-z0-9_-]+$' and char_length(room) between 12 and 64);

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  visitor_key text not null check (char_length(visitor_key) between 8 and 64),
  event text not null check (event in (
    'visit_new',
    'visit_return',
    'open_nannies',
    'submit_booking',
    'submit_nanny_request',
    'submit_nanny',
    'call_join',
    'call_drop',
    'call_reconnect',
    'chat_send'
  )),
  created_at timestamptz not null default now()
);

create index if not exists analytics_events_created_at on public.analytics_events (created_at desc);
create index if not exists analytics_events_visitor_key on public.analytics_events (visitor_key, created_at desc);

alter table public.analytics_events enable row level security;
revoke all on table public.analytics_events from anon, authenticated, public;

drop function if exists public.list_checked_nannies();
create function public.list_checked_nannies()
returns table (
  id text,
  name text,
  city text,
  district text,
  ages text[],
  schedule text[],
  rate integer,
  experience_years integer,
  duties text[],
  about text
)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, n.name, n.city, n.district, n.ages, n.schedule, n.rate, n.experience_years, n.duties, n.about
  from public.nannies n
  where n.checked = true
  order by n.created_at desc
  limit 100;
$$;

drop function if exists public.submit_nanny(text, text, text, text[], text[], integer, text, text);
create function public.submit_nanny(
  p_id text,
  p_name text,
  p_district text,
  p_ages text[],
  p_schedule text[],
  p_rate integer,
  p_about text,
  p_contact text,
  p_city text default 'Казань'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_id is null or p_id !~ '^nanny-[A-Za-z0-9_-]{8,40}$' then
    raise exception 'bad nanny id';
  end if;
  if p_city is null or char_length(btrim(p_city)) < 1 or char_length(btrim(p_city)) > 80 then
    raise exception 'bad city';
  end if;
  if p_district is null or char_length(btrim(p_district)) < 1 or char_length(btrim(p_district)) > 40 then
    raise exception 'bad district';
  end if;
  insert into public.nannies (
    id, name, city, district, ages, schedule, rate, experience_years, duties, about, checked
  ) values (
    p_id,
    btrim(p_name),
    btrim(p_city),
    btrim(p_district),
    p_ages,
    p_schedule,
    p_rate,
    1,
    array['по договорённости'],
    btrim(p_about),
    false
  );
  insert into public.nanny_contacts (nanny_id, contact)
  values (p_id, btrim(p_contact));
  return true;
end;
$$;

drop function if exists public.submit_nanny_request(text, text, text, text, text, text);
create function public.submit_nanny_request(
  p_nanny_id text,
  p_nanny_name text,
  p_district text,
  p_mom_name text,
  p_contact text,
  p_note text,
  p_city text default 'Казань'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.nanny_requests (nanny_id, nanny_name, city, district, mom_name, contact, note)
  values (
    btrim(p_nanny_id),
    btrim(p_nanny_name),
    coalesce(nullif(btrim(p_city), ''), 'Казань'),
    btrim(p_district),
    btrim(p_mom_name),
    btrim(p_contact),
    coalesce(btrim(p_note), '')
  );
  return true;
end;
$$;

drop function if exists public.submit_booking(text, text, text, text);
create function public.submit_booking(
  p_name text,
  p_contact text,
  p_when text,
  p_note text,
  p_city text default 'Казань'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.bookings (name, contact, when_text, note, city)
  values (
    btrim(p_name),
    btrim(p_contact),
    coalesce(btrim(p_when), ''),
    coalesce(btrim(p_note), ''),
    coalesce(nullif(btrim(p_city), ''), 'Казань')
  );
  return true;
end;
$$;

create or replace function public.list_chat_messages(p_room text)
returns table (
  id text,
  name text,
  body text,
  sender_key text,
  sent_at bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_room is null or p_room !~ '^(MamaChat|MamaKabinet)-[A-Za-z0-9_-]+$' or char_length(p_room) > 64 then
    raise exception 'bad room';
  end if;
  return query
    select m.id, m.name, m.body, m.sender_key, m.sent_at
    from public.chat_messages m
    where m.room = p_room
    order by m.sent_at asc
    limit 200;
end;
$$;

create or replace function public.send_chat_message(
  p_id text,
  p_room text,
  p_name text,
  p_body text,
  p_sender_key text,
  p_sent_at bigint
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_room is null or p_room !~ '^(MamaChat|MamaKabinet)-[A-Za-z0-9_-]+$' or char_length(p_room) > 64 then
    raise exception 'bad room';
  end if;
  insert into public.chat_messages (id, room, name, body, sender_key, sent_at)
  values (p_id, p_room, btrim(p_name), btrim(p_body), p_sender_key, p_sent_at)
  on conflict (id) do nothing;
  return true;
end;
$$;

create or replace function public.track_event(p_visitor_key text, p_event text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_visitor_key is null or char_length(p_visitor_key) < 8 or char_length(p_visitor_key) > 64 then
    raise exception 'bad visitor';
  end if;
  if p_event is null or p_event not in (
    'visit_new',
    'visit_return',
    'open_nannies',
    'submit_booking',
    'submit_nanny_request',
    'submit_nanny',
    'call_join',
    'call_drop',
    'call_reconnect',
    'chat_send'
  ) then
    raise exception 'bad event';
  end if;
  insert into public.analytics_events (visitor_key, event)
  values (p_visitor_key, p_event);
  return true;
end;
$$;

revoke all on function public.list_checked_nannies() from public;
revoke all on function public.submit_nanny(text, text, text, text[], text[], integer, text, text, text) from public;
revoke all on function public.submit_nanny_request(text, text, text, text, text, text, text) from public;
revoke all on function public.submit_booking(text, text, text, text, text) from public;
revoke all on function public.list_chat_messages(text) from public;
revoke all on function public.send_chat_message(text, text, text, text, text, bigint) from public;
revoke all on function public.track_event(text, text) from public;

grant execute on function public.list_checked_nannies() to anon, authenticated;
grant execute on function public.submit_nanny(text, text, text, text[], text[], integer, text, text, text) to anon, authenticated;
grant execute on function public.submit_nanny_request(text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.submit_booking(text, text, text, text, text) to anon, authenticated;
grant execute on function public.list_chat_messages(text) to anon, authenticated;
grant execute on function public.send_chat_message(text, text, text, text, text, bigint) to anon, authenticated;
grant execute on function public.track_event(text, text) to anon, authenticated;
