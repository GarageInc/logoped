-- Return visits stay in analytics. Telegram gets the first visit only.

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
  if p_event not in ('visit_return', 'submit_booking', 'submit_nanny_request', 'submit_nanny', 'chat_send') then
    perform public.notify_payload(jsonb_build_object('event', p_event));
  end if;
  return true;
end;
$$;
