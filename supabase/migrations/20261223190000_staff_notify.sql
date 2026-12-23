-- Verified staff badges and admin Telegram alerts.
-- Bot token stays in function secrets, not in the site.

create table if not exists public.staff (
  id text primary key,
  name text not null check (char_length(name) between 1 and 80),
  role text not null check (role in ('therapist', 'staff')),
  city text not null default '' check (char_length(city) <= 80),
  about text not null default '' check (char_length(about) <= 2000),
  contact text not null default '' check (char_length(contact) <= 80),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.staff enable row level security;
revoke all on table public.staff from anon, authenticated, public;

create table if not exists public.notify_config (
  id boolean primary key default true check (id),
  function_url text not null,
  notify_secret text not null
);

alter table public.notify_config enable row level security;
revoke all on table public.notify_config from anon, authenticated, public;

create or replace function public.notify_admin(p_text text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg public.notify_config%rowtype;
begin
  if p_text is null or btrim(p_text) = '' then
    return;
  end if;
  select * into cfg from public.notify_config where id = true;
  if not found then
    return;
  end if;
  begin
    perform net.http_post(
      url := cfg.function_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-notify-secret', cfg.notify_secret
      ),
      body := jsonb_build_object('text', left(btrim(p_text), 3500))
    );
  exception
    when undefined_function then
      null;
    when others then
      null;
  end;
end;
$$;

revoke all on function public.notify_admin(text) from public, anon, authenticated;

create or replace function public.list_verified_staff()
returns table (
  id text,
  name text,
  role text,
  city text,
  about text
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.name, s.role, s.city, s.about
  from public.staff s
  where s.verified = true
  order by s.role, s.name
  limit 100;
$$;

create or replace function public.admin_list_staff()
returns table (
  id text,
  name text,
  role text,
  city text,
  about text,
  contact text,
  verified boolean,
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
    select s.id, s.name, s.role, s.city, s.about, s.contact, s.verified, s.created_at
    from public.staff s
    order by s.verified asc, s.created_at desc;
end;
$$;

create or replace function public.admin_save_staff(
  p_id text,
  p_name text,
  p_role text,
  p_city text,
  p_about text,
  p_contact text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;
  if p_id is null or p_id !~ '^staff-[A-Za-z0-9_-]{8,40}$' then
    raise exception 'bad staff id';
  end if;
  if p_role is null or p_role not in ('therapist', 'staff') then
    raise exception 'bad role';
  end if;
  insert into public.staff (id, name, role, city, about, contact, verified)
  values (
    p_id,
    btrim(p_name),
    p_role,
    btrim(coalesce(p_city, '')),
    btrim(coalesce(p_about, '')),
    btrim(coalesce(p_contact, '')),
    false
  )
  on conflict (id) do update
    set name = excluded.name,
        role = excluded.role,
        city = excluded.city,
        about = excluded.about,
        contact = excluded.contact;
  perform public.notify_admin('Сохранили карточку персонала: ' || btrim(p_name));
  return true;
end;
$$;

create or replace function public.admin_set_staff_verified(p_id text, p_verified boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  person_name text;
begin
  if not public.is_admin() then
    raise exception 'not admin';
  end if;
  update public.staff
    set verified = coalesce(p_verified, false)
    where id = p_id
    returning name into person_name;
  if person_name is null then
    return false;
  end if;
  perform public.notify_admin(
    case when coalesce(p_verified, false)
      then 'Поставили бейдж проверки: ' || person_name
      else 'Сняли бейдж проверки: ' || person_name
    end
  );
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
    'open_call',
    'open_chat',
    'submit_booking',
    'submit_nanny_request',
    'submit_nanny',
    'save_profile',
    'call_join',
    'call_drop',
    'call_reconnect',
    'call_fail',
    'camera_fail',
    'chat_send'
  ) then
    raise exception 'bad event';
  end if;
  insert into public.analytics_events (visitor_key, event)
  values (p_visitor_key, p_event);
  if p_event not in ('submit_booking', 'submit_nanny_request', 'submit_nanny', 'chat_send') then
    perform public.notify_admin(
      case p_event
        when 'visit_new' then 'Первый заход на сайт'
        when 'visit_return' then 'Повторный заход на сайт'
        when 'open_nannies' then 'Открыли поиск няни'
        when 'open_call' then 'Открыли созвон'
        when 'open_chat' then 'Открыли чат'
        when 'save_profile' then 'Сохранили карточку в личном кабинете'
        when 'call_join' then 'Вошли на занятие'
        when 'call_drop' then 'Связь на занятии оборвалась'
        when 'call_reconnect' then 'Связь на занятии восстановилась'
        when 'call_fail' then 'Созвон не соединился'
        when 'camera_fail' then 'Камера или микрофон не включились'
        else 'Событие на сайте'
      end
    );
  end if;
  return true;
end;
$$;

create or replace function public.notify_booking()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.notify_admin(
    'Запись к логопеду' || chr(10) ||
    coalesce(new.name, '') || chr(10) ||
    'Город: ' || coalesce(new.city, '') || chr(10) ||
    'Контакт: ' || coalesce(new.contact, '')
  );
  return new;
end;
$$;

create or replace function public.notify_nanny_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.notify_admin(
    'Заявка няне' || chr(10) ||
    coalesce(new.mom_name, '') || chr(10) ||
    'Няня: ' || coalesce(new.nanny_name, '') || chr(10) ||
    'Город: ' || coalesce(new.city, '') || chr(10) ||
    'Контакт: ' || coalesce(new.contact, '')
  );
  return new;
end;
$$;

create or replace function public.notify_nanny_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_admin('Новая анкета няни: ' || coalesce(new.name, '') || ', ' || coalesce(new.city, ''));
  elsif tg_op = 'UPDATE' and old.checked is distinct from new.checked then
    perform public.notify_admin(
      case when new.checked
        then 'Поставили бейдж проверки няне: ' || new.name
        else 'Сняли бейдж проверки у няни: ' || new.name
      end
    );
  end if;
  return new;
end;
$$;

create or replace function public.notify_chat_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.notify_admin(
    'Сообщение в чате' || chr(10) ||
    coalesce(new.room, '') || chr(10) ||
    coalesce(new.name, '') || ': ' || left(coalesce(new.body, ''), 180)
  );
  return new;
end;
$$;

drop trigger if exists notify_booking on public.bookings;
create trigger notify_booking
after insert on public.bookings
for each row execute function public.notify_booking();

drop trigger if exists notify_nanny_request on public.nanny_requests;
create trigger notify_nanny_request
after insert on public.nanny_requests
for each row execute function public.notify_nanny_request();

drop trigger if exists notify_nanny_profile on public.nannies;
create trigger notify_nanny_profile
after insert or update on public.nannies
for each row execute function public.notify_nanny_profile();

drop trigger if exists notify_chat_message on public.chat_messages;
create trigger notify_chat_message
after insert on public.chat_messages
for each row execute function public.notify_chat_message();

revoke all on function public.list_verified_staff() from public;
revoke all on function public.admin_list_staff() from public;
revoke all on function public.admin_save_staff(text, text, text, text, text, text) from public;
revoke all on function public.admin_set_staff_verified(text, boolean) from public;

grant execute on function public.list_verified_staff() to anon, authenticated;
grant execute on function public.admin_list_staff() to authenticated;
grant execute on function public.admin_save_staff(text, text, text, text, text, text) to authenticated;
grant execute on function public.admin_set_staff_verified(text, boolean) to authenticated;
grant execute on function public.track_event(text, text) to anon, authenticated;
