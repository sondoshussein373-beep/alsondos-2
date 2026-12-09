-- Run only in the separate staging Supabase project, AFTER the existing app schema.
begin;
create table if not exists public.alsondos_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 2048 and endpoint like 'https://%'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth_key text not null check (auth_key ~ '^[A-Za-z0-9_-]{22}$'),
  zone text not null default 'UTC' check (char_length(zone) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists als_push_devices_user on public.alsondos_push_devices(user_id);
alter table public.alsondos_push_devices enable row level security;
revoke all on public.alsondos_push_devices from anon, public;
grant select, insert, update, delete on public.alsondos_push_devices to authenticated;
grant select, insert, update, delete on public.alsondos_push_devices to service_role;
drop policy if exists own_push_device on public.alsondos_push_devices;
create policy own_push_device on public.alsondos_push_devices to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.alsondos_push_deliveries (
  device_id uuid not null references public.alsondos_push_devices(id) on delete cascade,
  task_id text not null,
  due_key text not null,
  claimed_at timestamptz not null default now(),
  primary key (device_id,task_id,due_key)
);
alter table public.alsondos_push_deliveries enable row level security;
revoke all on public.alsondos_push_deliveries from anon, authenticated, public;
grant select, insert, delete on public.alsondos_push_deliveries to service_role;

create or replace function public.alsondos_claim_due_push()
returns table (
  device_id uuid, task_id text, due_key text, endpoint text, p256dh text, auth_key text
) language sql security invoker set search_path = ''
as $$
  with candidate as materialized (
    select distinct d.id as device, t.id as task, (t.due_date || 'T' || t.due_time) as due
    from public.alsondos_push_devices d
    join pg_catalog.pg_timezone_names tz on tz.name=d.zone
    left join public.user_preferences p on p.user_id=d.user_id
    cross join generate_series(date_trunc('minute', now())-interval '4 minutes',
                              date_trunc('minute', now()),interval '1 minute') as minutes(slot)
    join public.tasks t on t.user_id=d.user_id and t.status='current'
       and t.due_date=to_char(minutes.slot at time zone tz.name,'YYYY-MM-DD')
       and t.due_time=to_char(minutes.slot at time zone tz.name,'HH24:MI')
    where coalesce(p.notifications_enabled, true)
      and not exists (select 1 from public.alsondos_push_deliveries a
         where a.device_id=d.id and a.task_id=t.id and a.due_key=(t.due_date || 'T' || t.due_time))
    order by due, device, task limit 100
  ), claimed as (
     insert into public.alsondos_push_deliveries as x(device_id,task_id,due_key)
     select device,task,due from candidate
     on conflict on constraint alsondos_push_deliveries_pkey do nothing
     returning x.device_id,x.task_id,x.due_key
  )
  select c.device_id,c.task_id,c.due_key,d.endpoint,d.p256dh,d.auth_key
  from claimed c join public.alsondos_push_devices d on d.id=c.device_id;
$$;
revoke execute on function public.alsondos_claim_due_push() from anon, authenticated, public;
grant execute on function public.alsondos_claim_due_push() to service_role;
commit;
