-- Longer bind codes, keep a bound site profile, mark clarify reply sent only after delivery.

drop function if exists public.submit_nanny(text, text, text, text[], text[], integer, text, text, text, text);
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
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  code text;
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
  loop
    code := 'МК-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    exit when not exists (select 1 from public.nannies n where n.bind_code = code);
  end loop;
  insert into public.nannies (
    id, name, city, district, ages, schedule, rate, experience_years, duties, about, checked, kind, available, bind_code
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
    true,
    code
  );
  insert into public.nanny_contacts (nanny_id, contact)
  values (p_id, btrim(p_contact));
  return code;
end;
$$;

revoke all on function public.submit_nanny(text, text, text, text[], text[], integer, text, text, text, text) from public;
grant execute on function public.submit_nanny(text, text, text, text[], text[], integer, text, text, text, text) to anon, authenticated;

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
  code text;
  stored_contact text;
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
    chat := btrim(coalesce(p_payload->>'chat_id', ''));
    select * into nanny_row
    from public.nannies n
    where n.telegram_chat_id = chat
    order by n.created_at desc
    limit 1;
    if found then
      select c.contact into stored_contact from public.nanny_contacts c where c.nanny_id = nanny_row.id;
      if nanny_row.checked or stored_contact is distinct from ('bot:' || chat) then
        return jsonb_build_object('ok', true, 'id', nanny_row.id);
      end if;
      update public.nannies
        set name = btrim(p_payload->>'name'),
            city = btrim(p_payload->>'city'),
            district = btrim(p_payload->>'district'),
            ages = array(select jsonb_array_elements_text(coalesce(p_payload->'ages', '["3-7"]'::jsonb))),
            schedule = array(select jsonb_array_elements_text(coalesce(p_payload->'schedule', '["day","evening"]'::jsonb))),
            rate = greatest(1, least(20000, coalesce((p_payload->>'rate')::integer, 450))),
            about = btrim(p_payload->>'about'),
            kind = coalesce(nullif(p_payload->>'kind', ''), nanny_row.kind),
            available = true
        where id = nanny_row.id;
      return jsonb_build_object('ok', true, 'id', nanny_row.id);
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
      chat
    );
    insert into public.nanny_contacts (nanny_id, contact)
    values (new_id, coalesce(nullif(btrim(p_payload->>'contact'), ''), 'bot:' || chat));
    return jsonb_build_object('ok', true, 'id', new_id);
  end if;

  if p_action = 'bind_specialist' then
    code := upper(replace(btrim(coalesce(p_payload->>'contact', '')), ' ', ''));
    code := replace(code, 'MK-', 'МК-');
    if code !~ '^МК-' and code ~ '^[A-Z0-9]{6,12}$' then
      code := 'МК-' || code;
    end if;
    if char_length(code) < 8 then
      return jsonb_build_object('ok', false);
    end if;
    update public.nannies
      set telegram_chat_id = btrim(p_payload->>'chat_id'),
          bind_code = null
      where telegram_chat_id is null
        and bind_code = code;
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
      'new',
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
      'district', request_row.district
    );
  end if;

  if p_action = 'mark_request_sent' then
    update public.nanny_requests
      set status = 'sent'
      where id = (p_payload->>'id')::uuid
        and status = 'new';
    return jsonb_build_object('ok', found);
  end if;

  if p_action = 'site_request_ping' then
    if char_length(btrim(coalesce(p_payload->>'mom_name', ''))) < 1
      or char_length(btrim(coalesce(p_payload->>'contact', ''))) < 1 then
      return jsonb_build_object('ok', false);
    end if;
    select * into request_row
    from public.nanny_requests r
    where r.nanny_id = p_payload->>'nanny_id'
      and r.mom_name = btrim(p_payload->>'mom_name')
      and r.contact = btrim(p_payload->>'contact')
    order by r.created_at desc
    limit 1;
    if not found then
      return jsonb_build_object('ok', false);
    end if;
    select * into nanny_row from public.nannies n where n.id = request_row.nanny_id;
    if nanny_row.checked is true and nanny_row.available is true and nanny_row.telegram_chat_id is not null then
      return jsonb_build_object(
        'ok', true,
        'id', request_row.id::text,
        'specialist_chat_id', nanny_row.telegram_chat_id,
        'mom_name', request_row.mom_name,
        'city', request_row.city,
        'district', request_row.district,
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
          status = 'new'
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

revoke all on function public.care_bot(text, text, jsonb) from public;
grant execute on function public.care_bot(text, text, jsonb) to anon, authenticated;
revoke all on function public.bot_secret_ok(text) from anon, authenticated, public;
