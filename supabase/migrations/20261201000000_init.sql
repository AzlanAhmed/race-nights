-- =========================================================
-- Race Nights — initial schema
-- Profiles, events, RSVPs, private contacts, RLS policies.
-- =========================================================

create extension if not exists "pgcrypto";

-- ---------- Profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (char_length(username) between 2 and 32),
  handle text not null,
  car text,
  role text,
  bio text,
  avatar_color text not null default 'c1',
  nights integer not null default 0,
  wins integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_handle_key on public.profiles (lower(handle));

alter table public.profiles enable row level security;

drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ---------- updated_at helper ----------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------- Private contacts (phone never exposed publicly) ----------
create table if not exists public.private_contacts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  phone text,
  updated_at timestamptz not null default now()
);

alter table public.private_contacts enable row level security;

drop policy if exists contacts_select_own on public.private_contacts;
create policy contacts_select_own on public.private_contacts
  for select to authenticated using (user_id = auth.uid());

drop policy if exists contacts_insert_own on public.private_contacts;
create policy contacts_insert_own on public.private_contacts
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists contacts_update_own on public.private_contacts;
create policy contacts_update_own on public.private_contacts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists contacts_touch on public.private_contacts;
create trigger contacts_touch
  before update on public.private_contacts
  for each row execute function public.touch_updated_at();

-- ---------- New auth user -> profile ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base text;
  candidate text;
  n int := 0;
  colors text[] := array['c1', 'c2', 'c3', 'c4', 'c5'];
begin
  base := lower(
    regexp_replace(
      coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(new.email, '@', 1)),
      '[^a-zA-Z0-9_.]', '', 'g'
    )
  );
  if base is null or base = '' then
    base := 'driver';
  end if;

  candidate := '@' || base;
  while exists (select 1 from public.profiles p where lower(p.handle) = lower(candidate)) loop
    n := n + 1;
    candidate := '@' || base || n::text;
  end loop;

  insert into public.profiles (id, username, handle, car, role, avatar_color)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(new.email, '@', 1)),
    candidate,
    nullif(new.raw_user_meta_data ->> 'car', ''),
    nullif(new.raw_user_meta_data ->> 'role', ''),
    colors[1 + (abs(hashtext(new.id::text)) % array_length(colors, 1))]
  )
  on conflict (id) do nothing;

  insert into public.private_contacts (user_id, phone)
  values (new.id, nullif(new.raw_user_meta_data ->> 'phone', ''))
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Events ----------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 80),
  venue text not null check (char_length(venue) between 2 and 80),
  starts_at timestamptz not null,
  type text not null check (type in ('Sprint', 'Drift', 'Street', 'Meet')),
  description text,
  host_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists events_starts_at_idx on public.events (starts_at);

alter table public.events enable row level security;

drop policy if exists events_select_authenticated on public.events;
create policy events_select_authenticated on public.events
  for select to authenticated using (true);

drop policy if exists events_insert_own on public.events;
create policy events_insert_own on public.events
  for insert to authenticated with check (host_id = auth.uid());

drop policy if exists events_update_own on public.events;
create policy events_update_own on public.events
  for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());

drop policy if exists events_delete_own on public.events;
create policy events_delete_own on public.events
  for delete to authenticated using (host_id = auth.uid());

-- ---------- RSVPs ----------
create table if not exists public.rsvps (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

alter table public.rsvps enable row level security;

drop policy if exists rsvps_select_authenticated on public.rsvps;
create policy rsvps_select_authenticated on public.rsvps
  for select to authenticated using (true);

drop policy if exists rsvps_insert_own on public.rsvps;
create policy rsvps_insert_own on public.rsvps
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists rsvps_delete_own on public.rsvps;
create policy rsvps_delete_own on public.rsvps
  for delete to authenticated using (user_id = auth.uid());

-- ---------- Grants ----------
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.private_contacts to authenticated;
grant select, insert, update, delete on public.events to authenticated;
grant select, insert, delete on public.rsvps to authenticated;

-- ---------- Seed events (only if the table is empty) ----------
insert into public.events (title, venue, starts_at, type, description)
select v.title, v.venue, v.starts_at, v.type, v.description
from (
  values
    ('Midnight Sprint — Riverside Lot', 'Riverside Industrial Lot', date_trunc('day', now()) + interval '1 day 18 hours 30 minutes', 'Sprint', 'Roll-in at 23:30, first run at midnight. Bring a helmet and respect the cone lines.'),
    ('Afterhours Drift Session', 'Old Airfield, East Gate', date_trunc('day', now()) + interval '2 days 19 hours', 'Drift', 'Low-speed angle practice on the skid pad. No street driving, no drama.'),
    ('Cruise & Coffee (Night Edition)', 'Harbor View Lay-by', date_trunc('day', now()) + interval '3 days 18 hours 15 minutes', 'Meet', 'A chill meet to swap builds, photos and stories. All cars welcome.'),
    ('River Run — Time Attacks', 'Riverside Industrial Lot', date_trunc('day', now()) + interval '5 days 18 hours 45 minutes', 'Sprint', 'Clock runs against yourself. Best average time takes the bragging rights.'),
    ('Twin Turbo Takeover', 'Northside Depot', date_trunc('day', now()) + interval '7 days 18 hours 30 minutes', 'Street', 'Big power, late night. Strict no-spectator policy on the run strip.')
) as v (title, venue, starts_at, type, description)
where not exists (select 1 from public.events);
