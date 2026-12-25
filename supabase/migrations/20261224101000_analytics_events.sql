-- track_event already accepts these site events. The table check must match.

alter table public.analytics_events drop constraint if exists analytics_events_event_check;

alter table public.analytics_events
  add constraint analytics_events_event_check check (event in (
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
  ));
