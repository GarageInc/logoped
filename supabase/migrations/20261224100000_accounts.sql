-- Optional cabinet accounts. Local history still works without login.

create table if not exists public.account_cabinets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  snapshot jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.account_cabinets enable row level security;
revoke all on table public.account_cabinets from anon, authenticated, public;

create or replace function public.load_account_cabinet()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  data jsonb;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  select snapshot into data
  from public.account_cabinets
  where user_id = auth.uid();
  return data;
end;
$$;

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
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then
    raise exception 'bad snapshot';
  end if;
  if coalesce(p_snapshot->>'version', '') <> '1' then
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

revoke all on function public.load_account_cabinet() from public, anon;
revoke all on function public.save_account_cabinet(jsonb) from public, anon;
grant execute on function public.load_account_cabinet() to authenticated;
grant execute on function public.save_account_cabinet(jsonb) to authenticated;
