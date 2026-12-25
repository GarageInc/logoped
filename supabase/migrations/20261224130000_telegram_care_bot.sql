-- Telegram flow for parents and nanny-therapists.
-- Tables stay closed. The bot talks through care_bot with a server secret.

alter table public.nannies add column if not exists kind text not null default 'nanny';
alter table public.nannies add column if not exists available boolean not null default true;
alter table public.nannies add column if not exists telegram_chat_id text;

alter table public.nannies drop constraint if exists nannies_kind_check;
alter table public.nannies
  add constraint nannies_kind_check check (kind in ('nanny', 'therapist', 'both'));

alter table public.nanny_requests add column if not exists status text not null default 'new';
alter table public.nanny_requests add column if not exists need text not null default 'sit';
alter table public.nanny_requests add column if not exists parent_chat_id text;
alter table public.nanny_requests add column if not exists room text;
alter table public.nanny_requests add column if not exists specialist_note text not null default '';

alter table public.nanny_requests drop constraint if exists nanny_requests_status_check;
alter table public.nanny_requests
  add constraint nanny_requests_status_check check (status in ('new', 'sent', 'taken', 'declined', 'clarify'));
alter table public.nanny_requests drop constraint if exists nanny_requests_need_check;
alter table public.nanny_requests
  add constraint nanny_requests_need_check check (need in ('sit', 'lesson', 'both'));

create table if not exists public.bot_config (
  id integer primary key default 1 check (id = 1),
  bot_secret text not null check (char_length(bot_secret) >= 16)
);

create table if not exists public.bot_sessions (
  chat_id text primary key check (char_length(chat_id) between 1 and 32),
  role text not null default '' check (role in ('', 'parent', 'specialist')),
  step text not null default 'start',
  draft jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.bot_config enable row level security;
alter table public.bot_sessions enable row level security;
revoke all on table public.bot_config from anon, authenticated, public;
revoke all on table public.bot_sessions from anon, authenticated, public;

create or replace function public.bot_secret_ok(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.bot_config c
    where c.id = 1 and c.bot_secret = p_secret
  );
$$;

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
  about text,
  kind text
)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, n.name, n.city, n.district, n.ages, n.schedule, n.rate, n.experience_years, n.duties, n.about, n.kind
  from public.nannies n
  where n.checked = true and n.available = true
  order by n.created_at desc
  limit 100;
$$;

drop function if exists public.submit_nanny(text, text, text, text[], text[], integer, text, text);
drop function if exists public.submit_nanny(text, text, text, text[], text[], integer, text, text, text);
create function public.submit_nanny(
  p_id text,
  p_name text,
  p_district text,
  p_ages text[],
  p_schedule text[],
  p_rate integer,
  p_about text,
  p_contact text,
  p_city text default 'Казань',
  p_kind text default 'nanny'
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
  if p_kind is null or p_kind not in ('nanny', 'therapist', 'both') then
    raise exception 'bad kind';
  end if;
  insert into public.nannies (
    id, name, city, district, ages, schedule, rate, experience_years, duties, about, checked, kind, available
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
    false,
    p_kind,
    true
  );
  insert into public.nanny_contacts (nanny_id, contact)
  values (p_id, btrim(p_contact));
  return true;
end;
$$;

drop function if exists public.admin_list_nanny_requests();
create function public.admin_list_nanny_requests()
returns table (
  id uuid,
  nanny_id text,
  nanny_name text,
  city text,
  district text,
  mom_name text,
  contact text,
  note text,
  created_at timestamptz,
  status text,
  need text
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
    select r.id, r.nanny_id, r.nanny_name, r.city, r.district, r.mom_name, r.contact, r.note, r.created_at, r.status, r.need
    from public.nanny_requests r
    order by r.created_at desc
    limit 200;
end;
$$;

drop function if exists public.submit_nanny_request(text, text, text, text, text, text, text);
create function public.submit_nanny_request(
  p_nanny_id text,
  p_nanny_name text,
  p_district text,
  p_mom_name text,
  p_contact text,
  p_note text,
  p_city text default 'Казань',
  p_need text default 'sit'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_need is null or p_need not in ('sit', 'lesson', 'both') then
    raise exception 'bad need';
  end if;
  insert into public.nanny_requests (nanny_id, nanny_name, city, district, mom_name, contact, note, need, status)
  values (
    btrim(p_nanny_id),
    btrim(p_nanny_name),
    coalesce(nullif(btrim(p_city), ''), 'Казань'),
    btrim(p_district),
    btrim(p_mom_name),
    btrim(p_contact),
    coalesce(btrim(p_note), ''),
    p_need,
    'new'
  );
  return true;
end;
$$;

drop function if exists public.admin_list_nannies();
create function public.admin_list_nannies()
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
  created_at timestamptz,
  kind text,
  available boolean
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
    select n.id, n.name, n.city, n.district, n.ages, n.schedule, n.rate, n.about, n.checked, c.contact, n.created_at, n.kind, n.available
    from public.nannies n
    left join public.nanny_contacts c on c.nanny_id = n.id
    order by n.created_at desc
    limit 200;
end;
$$;

create or replace function public.care_bot(p_secret text, p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  chat text;
  session public.bot_sessions%rowtype;
  nanny_row public.nannies%rowtype;
  request_row public.nanny_requests%rowtype;
  rows jsonb;
  new_id text;
  room_code text;
begin
  if not public.bot_secret_ok(p_secret) then
    raise exception 'bad bot secret';
  end if;

  if p_action = 'load_session' then
    chat := btrim(coalesce(p_payload->>'chat_id', ''));
    select * into session from public.bot_sessions s where s.chat_id = chat;
    if not found then
      return jsonb_build_object('chat_id', chat, 'role', '', 'step', 'start', 'draft', '{}'::jsonb);
    end if;
    return jsonb_build_object('chat_id', session.chat_id, 'role', session.role, 'step', session.step, 'draft', session.draft);
  end if;

  if p_action = 'save_session' then
    chat := btrim(coalesce(p_payload->>'chat_id', ''));
    insert into public.bot_sessions (chat_id, role, step, draft, updated_at)
    values (
      chat,
      coalesce(p_payload->>'role', ''),
      coalesce(p_payload->>'step', 'start'),
      coalesce(p_payload->'draft', '{}'::jsonb),
      now()
    )
    on conflict (chat_id) do update
      set role = excluded.role,
          step = excluded.step,
          draft = excluded.draft,
          updated_at = now();
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'search' then
    select coalesce(jsonb_agg(item), '[]'::jsonb) into rows
    from (
      select jsonb_build_object(
        'id', n.id,
        'name', n.name,
        'city', n.city,
        'district', n.district,
        'ages', n.ages,
        'schedule', n.schedule,
        'rate', n.rate,
        'about', n.about,
        'kind', n.kind,
        'checked', n.checked
      ) as item
      from public.nannies n
      where n.checked = true
        and n.available = true
        and (coalesce(p_payload->>'city', '') = '' or lower(n.city) = lower(p_payload->>'city'))
        and (coalesce(p_payload->>'district', '') = '' or n.district = p_payload->>'district')
        and (coalesce(p_payload->>'age', '') = '' or p_payload->>'age' = any(n.ages))
        and (
          coalesce(p_payload->>'need', '') = ''
          or (p_payload->>'need' = 'both' and n.kind = 'both')
          or (p_payload->>'need' = 'sit' and n.kind in ('nanny', 'both'))
          or (p_payload->>'need' = 'lesson' and n.kind in ('therapist', 'both'))
        )
      order by n.created_at desc
      limit 3
    ) q;
    return jsonb_build_object('items', rows);
  end if;

  if p_action = 'submit_profile' then
    if p_payload->>'kind' is not null and p_payload->>'kind' not in ('nanny', 'therapist', 'both') then
      return jsonb_build_object('ok', false, 'reason', 'kind');
    end if;
    if char_length(btrim(coalesce(p_payload->>'name', ''))) < 1
      or char_length(btrim(coalesce(p_payload->>'city', ''))) < 1
      or char_length(btrim(coalesce(p_payload->>'district', ''))) < 1
      or char_length(btrim(coalesce(p_payload->>'about', ''))) < 1 then
      return jsonb_build_object('ok', false, 'reason', 'fields');
    end if;
    new_id := 'nanny-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    insert into public.nannies (
      id, name, city, district, ages, schedule, rate, experience_years, duties, about, checked, kind, available, telegram_chat_id
    ) values (
      new_id,
      btrim(p_payload->>'name'),
      btrim(p_payload->>'city'),
      btrim(p_payload->>'district'),
      array(select jsonb_array_elements_text(coalesce(p_payload->'ages', '["3-7"]'::jsonb))),
      array(select jsonb_array_elements_text(coalesce(p_payload->'schedule', '["day","evening"]'::jsonb))),
      greatest(1, least(20000, coalesce((p_payload->>'rate')::integer, 450))),
      1,
      array['по договорённости'],
      btrim(p_payload->>'about'),
      false,
      coalesce(nullif(p_payload->>'kind', ''), 'nanny'),
      true,
      btrim(p_payload->>'chat_id')
    );
    insert into public.nanny_contacts (nanny_id, contact)
    values (new_id, coalesce(nullif(btrim(p_payload->>'contact'), ''), 'telegram'));
    return jsonb_build_object('ok', true, 'id', new_id);
  end if;

  if p_action = 'bind_specialist' then
    update public.nannies
      set telegram_chat_id = btrim(p_payload->>'chat_id')
      where id = (
        select n.id from public.nannies n
        join public.nanny_contacts c on c.nanny_id = n.id
        where c.contact = btrim(p_payload->>'contact')
        order by n.created_at desc
        limit 1
      );
    return jsonb_build_object('ok', found);
  end if;

  if p_action = 'specialist_by_chat' then
    select * into nanny_row
    from public.nannies n
    where n.telegram_chat_id = btrim(p_payload->>'chat_id')
    order by n.created_at desc
    limit 1;
    if not found then
      return jsonb_build_object('found', false);
    end if;
    return jsonb_build_object(
      'found', true,
      'id', nanny_row.id,
      'name', nanny_row.name,
      'kind', nanny_row.kind,
      'checked', nanny_row.checked,
      'available', nanny_row.available
    );
  end if;

  if p_action = 'set_available' then
    update public.nannies
      set available = coalesce((p_payload->>'available')::boolean, true)
      where telegram_chat_id = btrim(p_payload->>'chat_id');
    return jsonb_build_object('ok', found);
  end if;

  if p_action = 'create_request' then
    select * into nanny_row from public.nannies n where n.id = p_payload->>'nanny_id';
    if not found or nanny_row.checked is not true or nanny_row.available is not true then
      return jsonb_build_object('ok', false, 'reason', 'missing');
    end if;
    insert into public.nanny_requests (
      nanny_id, nanny_name, city, district, mom_name, contact, note, status, need, parent_chat_id
    ) values (
      nanny_row.id,
      nanny_row.name,
      coalesce(nullif(btrim(p_payload->>'city'), ''), nanny_row.city),
      nanny_row.district,
      btrim(p_payload->>'mom_name'),
      coalesce(nullif(btrim(p_payload->>'contact'), ''), 'telegram'),
      coalesce(btrim(p_payload->>'note'), ''),
      case when nanny_row.telegram_chat_id is null or nanny_row.available is not true then 'new' else 'sent' end,
      coalesce(nullif(p_payload->>'need', ''), 'sit'),
      nullif(btrim(p_payload->>'chat_id'), '')
    )
    returning * into request_row;
    return jsonb_build_object(
      'ok', true,
      'id', request_row.id::text,
      'status', request_row.status,
      'specialist_chat_id', nanny_row.telegram_chat_id,
      'specialist_name', nanny_row.name,
      'kind', nanny_row.kind,
      'need', request_row.need,
      'mom_name', request_row.mom_name,
      'city', request_row.city,
      'district', request_row.district,
      'note', request_row.note
    );
  end if;

  if p_action = 'site_request_ping' then
    select * into request_row
    from public.nanny_requests r
    where r.nanny_id = p_payload->>'nanny_id'
    order by r.created_at desc
    limit 1;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
    select * into nanny_row from public.nannies n where n.id = request_row.nanny_id;
    if nanny_row.checked is true and nanny_row.available is true and nanny_row.telegram_chat_id is not null then
      update public.nanny_requests set status = 'sent' where id = request_row.id;
      return jsonb_build_object(
        'ok', true,
        'id', request_row.id::text,
        'specialist_chat_id', nanny_row.telegram_chat_id,
        'mom_name', request_row.mom_name,
        'city', request_row.city,
        'district', request_row.district,
        'note', request_row.note,
        'need', request_row.need,
        'kind', nanny_row.kind
      );
    end if;
    return jsonb_build_object('ok', false);
  end if;

  if p_action = 'answer_request' then
    select * into request_row from public.nanny_requests r where r.id = (p_payload->>'id')::uuid;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
    select * into nanny_row from public.nannies n where n.id = request_row.nanny_id;
    if nanny_row.telegram_chat_id is distinct from btrim(p_payload->>'chat_id') then
      return jsonb_build_object('ok', false, 'reason', 'owner');
    end if;
    if request_row.status not in ('new', 'sent', 'clarify') then
      return jsonb_build_object('ok', false, 'reason', 'closed');
    end if;
    if p_payload->>'answer' = 'take' then
      room_code := null;
      if request_row.need in ('lesson', 'both') or nanny_row.kind in ('therapist', 'both') then
        room_code := 'MamaKabinet-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
      end if;
      update public.nanny_requests
        set status = 'taken', room = room_code
        where id = request_row.id;
      return jsonb_build_object(
        'ok', true,
        'status', 'taken',
        'parent_chat_id', request_row.parent_chat_id,
        'parent_contact', request_row.contact,
        'mom_name', request_row.mom_name,
        'room', room_code,
        'need', request_row.need
      );
    end if;
    if p_payload->>'answer' = 'decline' then
      update public.nanny_requests set status = 'declined' where id = request_row.id;
      return jsonb_build_object(
        'ok', true,
        'status', 'declined',
        'parent_chat_id', request_row.parent_chat_id,
        'mom_name', request_row.mom_name
      );
    end if;
    if p_payload->>'answer' = 'clarify' then
      update public.nanny_requests
        set status = 'clarify',
            specialist_note = coalesce(btrim(p_payload->>'note'), '')
        where id = request_row.id;
      return jsonb_build_object(
        'ok', true,
        'status', 'clarify',
        'parent_chat_id', request_row.parent_chat_id,
        'note', coalesce(btrim(p_payload->>'note'), '')
      );
    end if;
    return jsonb_build_object('ok', false);
  end if;

  if p_action = 'parent_reply' then
    select * into request_row
    from public.nanny_requests r
    where r.parent_chat_id = btrim(p_payload->>'chat_id')
      and r.status = 'clarify'
    order by r.created_at desc
    limit 1;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
    select * into nanny_row from public.nannies n where n.id = request_row.nanny_id;
    update public.nanny_requests
      set note = left(request_row.note || ' / ' || btrim(p_payload->>'text'), 2000),
          status = 'sent'
      where id = request_row.id;
    return jsonb_build_object(
      'ok', true,
      'id', request_row.id::text,
      'specialist_chat_id', nanny_row.telegram_chat_id,
      'text', btrim(p_payload->>'text'),
      'need', request_row.need,
      'kind', nanny_row.kind
    );
  end if;

  return jsonb_build_object('ok', false, 'reason', 'unknown');
end;
$$;

revoke all on function public.bot_secret_ok(text) from public;
revoke all on function public.care_bot(text, text, jsonb) from public;
revoke all on function public.list_checked_nannies() from public;
revoke all on function public.submit_nanny(text, text, text, text[], text[], integer, text, text, text, text) from public;
revoke all on function public.admin_list_nannies() from public;
revoke all on function public.admin_list_nanny_requests() from public;
revoke all on function public.submit_nanny_request(text, text, text, text, text, text, text, text) from public;

grant execute on function public.list_checked_nannies() to anon, authenticated;
grant execute on function public.submit_nanny(text, text, text, text[], text[], integer, text, text, text, text) to anon, authenticated;
grant execute on function public.submit_nanny_request(text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_list_nannies() to authenticated;
grant execute on function public.admin_list_nanny_requests() to authenticated;
grant execute on function public.care_bot(text, text, jsonb) to anon, authenticated;
