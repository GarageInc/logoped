-- Shared cabinet data. Tables stay closed. The site talks only through these functions.

create table if not exists public.nannies (
  id text primary key,
  name text not null check (char_length(name) between 1 and 80),
  district text not null check (district in ('Вахитовский', 'Советский', 'Приволжский', 'Ново-Савиновский', 'Кировский', 'Московский')),
  ages text[] not null,
  schedule text[] not null,
  rate integer not null check (rate between 1 and 20000),
  experience_years integer not null check (experience_years between 0 and 60),
  duties text[] not null,
  about text not null check (char_length(about) between 1 and 2000),
  checked boolean not null default false,
  created_at timestamptz not null default now(),
  check (ages <@ array['0-1', '1-3', '3-7', '7+']::text[] and cardinality(ages) between 1 and 4),
  check (schedule <@ array['morning', 'day', 'evening', 'weekend', 'full']::text[] and cardinality(schedule) between 1 and 5),
  check (cardinality(duties) between 1 and 12)
);

create table if not exists public.nanny_contacts (
  nanny_id text primary key references public.nannies (id) on delete cascade,
  contact text not null check (char_length(contact) between 1 and 80)
);

create table if not exists public.nanny_requests (
  id uuid primary key default gen_random_uuid(),
  nanny_id text not null check (char_length(nanny_id) between 1 and 80),
  nanny_name text not null check (char_length(nanny_name) between 1 and 80),
  district text not null check (char_length(district) between 1 and 40),
  mom_name text not null check (char_length(mom_name) between 1 and 80),
  contact text not null check (char_length(contact) between 1 and 80),
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  contact text not null check (char_length(contact) between 1 and 80),
  when_text text not null default '' check (char_length(when_text) <= 200),
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id text primary key check (char_length(id) between 8 and 64),
  room text not null check (room ~ '^MamaChat-[A-Za-z0-9_-]+$' and char_length(room) between 12 and 64),
  name text not null check (char_length(name) between 1 and 40),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  sender_key text not null check (char_length(sender_key) between 8 and 64),
  sent_at bigint not null check (sent_at > 0 and sent_at < 1000000000000000),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_room_sent_at on public.chat_messages (room, sent_at);

alter table public.nannies enable row level security;
alter table public.nanny_contacts enable row level security;
alter table public.nanny_requests enable row level security;
alter table public.bookings enable row level security;
alter table public.chat_messages enable row level security;

revoke all on table public.nannies from anon, authenticated, public;
revoke all on table public.nanny_contacts from anon, authenticated, public;
revoke all on table public.nanny_requests from anon, authenticated, public;
revoke all on table public.bookings from anon, authenticated, public;
revoke all on table public.chat_messages from anon, authenticated, public;

create or replace function public.list_checked_nannies()
returns table (
  id text,
  name text,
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
  select n.id, n.name, n.district, n.ages, n.schedule, n.rate, n.experience_years, n.duties, n.about
  from public.nannies n
  where n.checked = true
  order by n.created_at desc
  limit 100;
$$;

create or replace function public.submit_nanny(
  p_id text,
  p_name text,
  p_district text,
  p_ages text[],
  p_schedule text[],
  p_rate integer,
  p_about text,
  p_contact text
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
  insert into public.nannies (
    id, name, district, ages, schedule, rate, experience_years, duties, about, checked
  ) values (
    p_id,
    btrim(p_name),
    p_district,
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

create or replace function public.submit_nanny_request(
  p_nanny_id text,
  p_nanny_name text,
  p_district text,
  p_mom_name text,
  p_contact text,
  p_note text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.nanny_requests (nanny_id, nanny_name, district, mom_name, contact, note)
  values (
    btrim(p_nanny_id),
    btrim(p_nanny_name),
    btrim(p_district),
    btrim(p_mom_name),
    btrim(p_contact),
    coalesce(btrim(p_note), '')
  );
  return true;
end;
$$;

create or replace function public.submit_booking(
  p_name text,
  p_contact text,
  p_when text,
  p_note text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.bookings (name, contact, when_text, note)
  values (
    btrim(p_name),
    btrim(p_contact),
    coalesce(btrim(p_when), ''),
    coalesce(btrim(p_note), '')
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
  if p_room is null or p_room !~ '^MamaChat-[A-Za-z0-9_-]+$' or char_length(p_room) > 64 then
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
  insert into public.chat_messages (id, room, name, body, sender_key, sent_at)
  values (p_id, p_room, btrim(p_name), btrim(p_body), p_sender_key, p_sent_at)
  on conflict (id) do nothing;
  return true;
end;
$$;

revoke all on function public.list_checked_nannies() from public;
revoke all on function public.submit_nanny(text, text, text, text[], text[], integer, text, text) from public;
revoke all on function public.submit_nanny_request(text, text, text, text, text, text) from public;
revoke all on function public.submit_booking(text, text, text, text) from public;
revoke all on function public.list_chat_messages(text) from public;
revoke all on function public.send_chat_message(text, text, text, text, text, bigint) from public;

grant execute on function public.list_checked_nannies() to anon, authenticated;
grant execute on function public.submit_nanny(text, text, text, text[], text[], integer, text, text) to anon, authenticated;
grant execute on function public.submit_nanny_request(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.submit_booking(text, text, text, text) to anon, authenticated;
grant execute on function public.list_chat_messages(text) to anon, authenticated;
grant execute on function public.send_chat_message(text, text, text, text, text, bigint) to anon, authenticated;
