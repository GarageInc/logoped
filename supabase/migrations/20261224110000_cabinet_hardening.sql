-- Keep notify failures visible, send event codes, and reject a broken cabinet snapshot.

create table if not exists public.notify_failures (
  id bigserial primary key,
  detail text not null default '',
  created_at timestamptz not null default now()
);

alter table public.notify_failures enable row level security;
revoke all on table public.notify_failures from anon, authenticated, public;

create or replace function public.notify_payload(p_body jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg public.notify_config%rowtype;
begin
  if p_body is null or p_body = '{}'::jsonb then
    return;
  end if;
  select * into cfg from public.notify_config where id = true;
  if not found then
    insert into public.notify_failures (detail) values ('notify config missing');
    return;
  end if;
  begin
    perform net.http_post(
      url := cfg.function_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-notify-secret', cfg.notify_secret
      ),
      body := p_body
    );
  exception
    when undefined_function then
      insert into public.notify_failures (detail) values ('notify http is unavailable');
      raise warning 'notify http is unavailable';
    when others then
      insert into public.notify_failures (detail) values (left(SQLERRM, 500));
      raise warning 'notify failed: %', SQLERRM;
  end;
end;
$$;

revoke all on function public.notify_payload(jsonb) from public, anon, authenticated;

create or replace function public.notify_admin(p_text text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_text is null or btrim(p_text) = '' then
    return;
  end if;
  perform public.notify_payload(jsonb_build_object('text', left(btrim(p_text), 3500)));
end;
$$;

revoke all on function public.notify_admin(text) from public, anon, authenticated;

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
    perform public.notify_payload(jsonb_build_object('event', p_event));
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
  perform public.notify_payload(
    jsonb_build_object(
      'title', 'Запись к логопеду',
      'lines', jsonb_build_array(
        coalesce(new.name, ''),
        'Город: ' || coalesce(new.city, ''),
        'Контакт: ' || coalesce(new.contact, '')
      )
    )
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
  perform public.notify_payload(
    jsonb_build_object(
      'title', 'Заявка няне',
      'lines', jsonb_build_array(
        coalesce(new.mom_name, ''),
        'Няня: ' || coalesce(new.nanny_name, ''),
        'Город: ' || coalesce(new.city, ''),
        'Контакт: ' || coalesce(new.contact, '')
      )
    )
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
    perform public.notify_payload(
      jsonb_build_object(
        'title', 'Новая анкета няни',
        'lines', jsonb_build_array(coalesce(new.name, ''), coalesce(new.city, ''))
      )
    );
  elsif tg_op = 'UPDATE' and old.checked is distinct from new.checked then
    perform public.notify_payload(
      jsonb_build_object(
        'text',
        case when new.checked
          then 'Поставили бейдж проверки няне: ' || new.name
          else 'Сняли бейдж проверки у няни: ' || new.name
        end
      )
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
  perform public.notify_payload(
    jsonb_build_object(
      'title', 'Сообщение в чате',
      'lines', jsonb_build_array(
        coalesce(new.room, ''),
        coalesce(new.name, '') || ': ' || left(coalesce(new.body, ''), 180)
      )
    )
  );
  return new;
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

create or replace function public.is_account_snapshot(p_snapshot jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
  item jsonb;
begin
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then
    return false;
  end if;
  if coalesce(p_snapshot->>'version', '') <> '1' then
    return false;
  end if;
  if char_length(coalesce(p_snapshot->>'profileId', '')) < 8 or char_length(p_snapshot->>'profileId') > 64 then
    return false;
  end if;
  if jsonb_typeof(p_snapshot->'updatedAt') <> 'number' then
    return false;
  end if;
  if jsonb_typeof(p_snapshot->'profile') <> 'object' then
    return false;
  end if;
  if jsonb_typeof(p_snapshot->'profile'->'name') <> 'string' or char_length(p_snapshot->'profile'->>'name') > 80 then
    return false;
  end if;
  if coalesce(p_snapshot->'profile'->>'role', '') not in ('mama', 'nanny', 'therapist') then
    return false;
  end if;
  if jsonb_typeof(p_snapshot->'profile'->'city') <> 'string' or char_length(p_snapshot->'profile'->>'city') > 80 then
    return false;
  end if;
  if jsonb_typeof(p_snapshot->'profile'->'contact') <> 'string' or char_length(p_snapshot->'profile'->>'contact') > 80 then
    return false;
  end if;
  if jsonb_typeof(p_snapshot->'events') <> 'array' or jsonb_array_length(p_snapshot->'events') > 300 then
    return false;
  end if;
  for item in select value from jsonb_array_elements(p_snapshot->'events')
  loop
    if jsonb_typeof(item) <> 'object' then
      return false;
    end if;
    if char_length(coalesce(item->>'id', '')) < 1 or char_length(item->>'id') > 64 then
      return false;
    end if;
    if coalesce(item->>'kind', '') not in ('nanny_request', 'booking', 'nanny_profile', 'lesson', 'chat', 'note') then
      return false;
    end if;
    if char_length(coalesce(item->>'title', '')) < 1 or char_length(item->>'title') > 120 then
      return false;
    end if;
    if jsonb_typeof(item->'detail') <> 'string' or char_length(item->>'detail') > 2000 then
      return false;
    end if;
    if jsonb_typeof(item->'at') <> 'number' then
      return false;
    end if;
    if item ? 'ref' and (jsonb_typeof(item->'ref') <> 'string' or char_length(item->>'ref') > 80) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

revoke all on function public.is_account_snapshot(jsonb) from public, anon, authenticated;

create or replace function public.save_account_cabinet(p_snapshot jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not public.is_account_snapshot(p_snapshot) then
    raise exception 'bad snapshot';
  end if;
  insert into public.account_cabinets (user_id, snapshot, updated_at)
  values (auth.uid(), p_snapshot, now())
  on conflict (user_id) do update
    set snapshot = excluded.snapshot,
        updated_at = now();
  return true;
end;
$$;
