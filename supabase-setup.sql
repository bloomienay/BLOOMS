-- BLOOMS Supabase schema
-- Admins are Supabase Auth users explicitly listed in public.admin_users.
-- Participant sign-in remains PIN-based and local; this schema syncs admin-managed state.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.blooms_app_state (
  storage_key text primary key check (left(storage_key, 7) = 'bloons.'),
  storage_value text not null default '',
  is_deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid references auth.users (id) on delete set null
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'blooms-photos',
  'blooms-photos',
  false,
  12582912,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.is_blooms_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

create or replace function public.sync_blooms_app_state(
  p_storage_key text,
  p_storage_value text,
  p_is_deleted boolean,
  p_expected_updated_at timestamptz
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_updated_at timestamptz;
  next_updated_at timestamptz := clock_timestamp();
  row_exists boolean;
begin
  if auth.uid() is null or not coalesce(public.is_blooms_admin(), false) then
    raise exception 'Garden Keeper authorization required' using errcode = '42501';
  end if;

  if p_storage_key is null or left(p_storage_key, 7) <> 'bloons.'
    or length(p_storage_key) > 200
    or octet_length(coalesce(p_storage_value, '')) > 8000000 then
    raise exception 'Invalid BLOOMS storage value' using errcode = '22023';
  end if;

  select state.updated_at into current_updated_at
  from public.blooms_app_state as state
  where state.storage_key = p_storage_key
  for update;
  row_exists := found;

  if not row_exists then
    if p_expected_updated_at is not null then
      raise exception 'BLOOMS storage changed on another device' using errcode = '40001';
    end if;
    insert into public.blooms_app_state (
      storage_key, storage_value, is_deleted, updated_at, updated_by
    ) values (
      p_storage_key, coalesce(p_storage_value, ''), coalesce(p_is_deleted, false),
      next_updated_at, auth.uid()
    );
    return next_updated_at;
  end if;

  if p_expected_updated_at is null or current_updated_at <> p_expected_updated_at then
    raise exception 'BLOOMS storage changed on another device' using errcode = '40001';
  end if;

  update public.blooms_app_state
  set storage_value = coalesce(p_storage_value, ''),
    is_deleted = coalesce(p_is_deleted, false),
    updated_at = next_updated_at,
    updated_by = auth.uid()
  where storage_key = p_storage_key;

  return next_updated_at;
end;
$$;

alter table public.admin_users enable row level security;
alter table public.blooms_app_state enable row level security;

drop policy if exists "Admins can read their own admin record" on public.admin_users;
create policy "Admins can read their own admin record"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Admins can read BLOOMS app state" on public.blooms_app_state;
create policy "Admins can read BLOOMS app state"
  on public.blooms_app_state for select to authenticated
  using ((select public.is_blooms_admin()));

drop policy if exists "Garden Keepers can manage BLOOMS photos" on storage.objects;
create policy "Garden Keepers can manage BLOOMS photos"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'blooms-photos'
    and (select public.is_blooms_admin())
  )
  with check (
    bucket_id = 'blooms-photos'
    and (select public.is_blooms_admin())
  );

revoke all on table public.admin_users from anon, authenticated;
revoke all on table public.blooms_app_state from anon, authenticated;
grant select on table public.admin_users to authenticated;
grant select on table public.blooms_app_state to authenticated;

revoke all on function public.is_blooms_admin() from public, anon;
grant execute on function public.is_blooms_admin() to authenticated;

revoke all on function public.sync_blooms_app_state(text, text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.sync_blooms_app_state(text, text, boolean, timestamptz) to authenticated;

-- Create admin accounts under Authentication -> Users, then add all admins
-- to the allowlist. Add as many rows as needed:
-- insert into public.admin_users (user_id)
-- select id from auth.users where email in ('admin1@example.com', 'admin2@example.com')
-- on conflict (user_id) do nothing;

-- Canonical application tables. `blooms_app_state` remains the versioned
-- synchronization source while these tables expose each domain as queryable rows.
create table if not exists public.blooms_participants (
  id text primary key,
  full_name text not null,
  place_of_birth text not null,
  date_of_birth date not null,
  pin text,
  division text not null,
  status text not null check (status in ('active', 'inactive')),
  data jsonb not null,
  created_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.blooms_participants
  add column if not exists pin text,
  add column if not exists data jsonb;

create table if not exists public.blooms_groups (
  id text primary key,
  name text not null,
  description text not null default '',
  color text not null,
  capacity integer not null,
  data jsonb not null,
  created_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.blooms_group_members (
  group_id text not null references public.blooms_groups(id) on delete cascade,
  participant_id text not null,
  position integer not null default 0,
  primary key (group_id, participant_id),
  unique (participant_id)
);

create table if not exists public.blooms_missions (
  id text primary key,
  display_order integer not null,
  status text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.blooms_companion_assignments (
  id text primary key,
  participant_id text not null unique,
  target_participant_id text not null,
  status text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.blooms_mission_progress (
  mission_id text not null,
  progress_id text not null,
  participant_id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (mission_id, progress_id),
  unique (mission_id, participant_id)
);

create table if not exists public.blooms_photo_submissions (
  submission_id text primary key,
  participant_id text not null,
  companion_id text not null,
  storage_path text not null,
  status text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.blooms_event_settings (
  storage_key text primary key,
  storage_value jsonb not null,
  updated_at timestamptz not null default now()
);

create or replace function public.sync_blooms_normalized_state()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  storage_key text;
  state_value jsonb;
  deleted boolean;
begin
  if tg_op = 'DELETE' then
    storage_key := old.storage_key;
    state_value := null;
    deleted := true;
  else
    storage_key := new.storage_key;
    deleted := new.is_deleted;
    state_value := case when deleted then null else new.storage_value::jsonb end;
    insert into public.blooms_event_settings (storage_key, storage_value, updated_at)
    values (storage_key, coalesce(state_value, 'null'::jsonb), coalesce(new.updated_at, now()))
    on conflict (storage_key) do update
      set storage_value = excluded.storage_value, updated_at = excluded.updated_at;
  end if;
  if tg_op = 'DELETE' then
    delete from public.blooms_event_settings as settings where settings.storage_key = old.storage_key;
  elsif deleted then
    delete from public.blooms_event_settings as settings where settings.storage_key = new.storage_key;
  end if;

  if storage_key = 'bloons.participants.v1' then
    if deleted then
      delete from public.blooms_participants;
    else
      if jsonb_typeof(state_value->'participants') <> 'array' then
        raise exception 'Invalid participant application state' using errcode = '22023';
      end if;
      insert into public.blooms_participants (
        id, full_name, place_of_birth, date_of_birth, pin,
        division, status, data, created_at, updated_at
      )
      select item->>'id', item->>'fullName', item->>'placeOfBirth', (item->>'dateOfBirth')::date,
        nullif(btrim(item->>'pin'), ''), item->>'division', item->>'status', item,
        nullif(item->>'createdAt', '')::timestamptz,
        coalesce(nullif(item->>'updatedAt', '')::timestamptz, now())
      from jsonb_array_elements(state_value->'participants') as item
      on conflict (id) do update set
        full_name = excluded.full_name, place_of_birth = excluded.place_of_birth,
        date_of_birth = excluded.date_of_birth, pin = excluded.pin,
        division = excluded.division, status = excluded.status,
        data = excluded.data, created_at = excluded.created_at,
        updated_at = excluded.updated_at;
      delete from public.blooms_participants as existing
      where not exists (
        select 1 from jsonb_array_elements(state_value->'participants') as item
        where item->>'id' = existing.id
      );
    end if;
  elsif storage_key = 'bloons.groups.v1' then
    if deleted then
      delete from public.blooms_groups;
    else
      if jsonb_typeof(state_value->'groups') <> 'array' then
        raise exception 'Invalid group application state' using errcode = '22023';
      end if;
      delete from public.blooms_group_members;
      insert into public.blooms_groups (id, name, description, color, capacity, data, created_at, updated_at)
      select item->>'id', item->>'name', coalesce(item->>'description', ''),
        item->>'color', (item->>'capacity')::integer, item,
        nullif(item->>'createdAt', '')::timestamptz,
        coalesce(nullif(item->>'updatedAt', '')::timestamptz, now())
      from jsonb_array_elements(state_value->'groups') as item
      on conflict (id) do update set
        name = excluded.name, description = excluded.description, color = excluded.color,
        capacity = excluded.capacity, data = excluded.data, updated_at = excluded.updated_at;
      insert into public.blooms_group_members (group_id, participant_id, position)
      select group_item->>'id', member.value, member.ordinality::integer
      from jsonb_array_elements(state_value->'groups') as group_item
      cross join lateral jsonb_array_elements_text(group_item->'memberIds')
        with ordinality as member(value, ordinality);
      delete from public.blooms_groups as existing
      where not exists (
        select 1 from jsonb_array_elements(state_value->'groups') as item
        where item->>'id' = existing.id
      );
    end if;
  elsif storage_key = 'bloons.missions.v1' then
    if deleted then
      delete from public.blooms_missions;
    else
      if jsonb_typeof(state_value->'missions') <> 'array' then
        raise exception 'Invalid mission application state' using errcode = '22023';
      end if;
      insert into public.blooms_missions (id, display_order, status, data, updated_at)
      select item->>'id', (item->>'displayOrder')::integer, item->>'status', item, now()
      from jsonb_array_elements(state_value->'missions') as item
      on conflict (id) do update set display_order = excluded.display_order,
        status = excluded.status, data = excluded.data, updated_at = excluded.updated_at;
      delete from public.blooms_missions as existing
      where not exists (
        select 1 from jsonb_array_elements(state_value->'missions') as item
        where item->>'id' = existing.id
      );
    end if;
  elsif storage_key = 'bloons.companion-assignments.v1' then
    if deleted then
      delete from public.blooms_companion_assignments;
    else
      if jsonb_typeof(state_value->'assignments') <> 'array' then
        raise exception 'Invalid companion assignment application state' using errcode = '22023';
      end if;
      insert into public.blooms_companion_assignments (
        id, participant_id, target_participant_id, status, data, updated_at
      )
      select item->>'id', item->>'participantId', item->>'targetParticipantId',
        item->>'status', item, coalesce(nullif(item->>'updatedAt', '')::timestamptz, now())
      from jsonb_array_elements(state_value->'assignments') as item
      on conflict (id) do update set
        participant_id = excluded.participant_id,
        target_participant_id = excluded.target_participant_id,
        status = excluded.status, data = excluded.data, updated_at = excluded.updated_at;
      delete from public.blooms_companion_assignments as existing
      where not exists (
        select 1 from jsonb_array_elements(state_value->'assignments') as item
        where item->>'id' = existing.id
      );
    end if;
  elsif storage_key in (
    'bloons.mission-progress.v1',
    'bloons.mission-02-progress.v1',
    'bloons.mission-03-progress.v1'
  ) then
    if storage_key = 'bloons.mission-progress.v1' then
      delete from public.blooms_mission_progress where mission_id = 'mission-01';
    elsif storage_key = 'bloons.mission-02-progress.v1' then
      delete from public.blooms_mission_progress where mission_id = 'mission-02';
    else
      delete from public.blooms_mission_progress where mission_id = 'mission-03';
    end if;
    if not deleted then
      if jsonb_typeof(state_value->'progress') <> 'array' then
        raise exception 'Invalid mission progress application state' using errcode = '22023';
      end if;
      insert into public.blooms_mission_progress (mission_id, progress_id, participant_id, data, updated_at)
      select item->>'missionId', item->>'progressId', item->>'participantId', item,
        coalesce(nullif(item->>'updatedAt', '')::timestamptz, now())
      from jsonb_array_elements(state_value->'progress') as item
      on conflict (mission_id, progress_id) do update set
        participant_id = excluded.participant_id, data = excluded.data, updated_at = excluded.updated_at;
    end if;
  elsif storage_key = 'bloons.photo-submissions.v1' then
    if deleted then
      delete from public.blooms_photo_submissions;
    else
      if jsonb_typeof(state_value->'submissions') <> 'array' then
        raise exception 'Invalid photo submission application state' using errcode = '22023';
      end if;
      insert into public.blooms_photo_submissions (
        submission_id, participant_id, companion_id, storage_path, status, data, updated_at
      )
      select item->>'submissionId', item->>'participantId', item->>'companionId',
        case when item->>'photoStorageReference' like 'storage://%'
          then substr(item->>'photoStorageReference', 11)
          else (item->>'participantId') || '/' || (item->>'submissionId') end,
        item->>'submissionStatus', item,
        coalesce(nullif(item->>'reviewedAt', '')::timestamptz,
          nullif(item->>'submittedAt', '')::timestamptz, now())
      from jsonb_array_elements(state_value->'submissions') as item
      on conflict (submission_id) do update set
        participant_id = excluded.participant_id, companion_id = excluded.companion_id,
        storage_path = excluded.storage_path, status = excluded.status,
        data = excluded.data, updated_at = excluded.updated_at;
      delete from public.blooms_photo_submissions as existing
      where not exists (
        select 1 from jsonb_array_elements(state_value->'submissions') as item
        where item->>'submissionId' = existing.submission_id
      );
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists sync_blooms_normalized_state_after_change on public.blooms_app_state;
create trigger sync_blooms_normalized_state_after_change
  after insert or update or delete on public.blooms_app_state
  for each row execute function public.sync_blooms_normalized_state();

update public.blooms_app_state set storage_value = storage_value;

alter table public.blooms_participants enable row level security;
alter table public.blooms_groups enable row level security;
alter table public.blooms_group_members enable row level security;
alter table public.blooms_missions enable row level security;
alter table public.blooms_companion_assignments enable row level security;
alter table public.blooms_mission_progress enable row level security;
alter table public.blooms_photo_submissions enable row level security;
alter table public.blooms_event_settings enable row level security;

drop policy if exists "Admins can read normalized BLOOMS data" on public.blooms_participants;
create policy "Admins can read normalized BLOOMS data" on public.blooms_participants
  for select to authenticated using ((select public.is_blooms_admin()));
drop policy if exists "Admins can read normalized BLOOMS data" on public.blooms_groups;
create policy "Admins can read normalized BLOOMS data" on public.blooms_groups
  for select to authenticated using ((select public.is_blooms_admin()));
drop policy if exists "Admins can read normalized BLOOMS data" on public.blooms_group_members;
create policy "Admins can read normalized BLOOMS data" on public.blooms_group_members
  for select to authenticated using ((select public.is_blooms_admin()));
drop policy if exists "Admins can read normalized BLOOMS data" on public.blooms_missions;
create policy "Admins can read normalized BLOOMS data" on public.blooms_missions
  for select to authenticated using ((select public.is_blooms_admin()));
drop policy if exists "Admins can read normalized BLOOMS data" on public.blooms_companion_assignments;
create policy "Admins can read normalized BLOOMS data" on public.blooms_companion_assignments
  for select to authenticated using ((select public.is_blooms_admin()));
drop policy if exists "Admins can read normalized BLOOMS data" on public.blooms_mission_progress;
create policy "Admins can read normalized BLOOMS data" on public.blooms_mission_progress
  for select to authenticated using ((select public.is_blooms_admin()));
drop policy if exists "Admins can read normalized BLOOMS data" on public.blooms_photo_submissions;
create policy "Admins can read normalized BLOOMS data" on public.blooms_photo_submissions
  for select to authenticated using ((select public.is_blooms_admin()));
drop policy if exists "Admins can read normalized BLOOMS data" on public.blooms_event_settings;
create policy "Admins can read normalized BLOOMS data" on public.blooms_event_settings
  for select to authenticated using ((select public.is_blooms_admin()));

revoke all on table public.blooms_participants, public.blooms_groups,
  public.blooms_group_members, public.blooms_missions,
  public.blooms_companion_assignments, public.blooms_mission_progress,
  public.blooms_photo_submissions, public.blooms_event_settings from anon, authenticated;
grant select on table public.blooms_participants, public.blooms_groups,
  public.blooms_group_members, public.blooms_missions,
  public.blooms_companion_assignments, public.blooms_mission_progress,
  public.blooms_photo_submissions, public.blooms_event_settings to authenticated;

revoke all on function public.sync_blooms_normalized_state() from public, anon, authenticated;

drop policy if exists "Garden Keepers can manage BLOOMS photos" on storage.objects;
drop policy if exists "Garden Keepers and assigned participants can access BLOOMS photos" on storage.objects;
drop policy if exists "Garden Keepers and owners can upload BLOOMS photos" on storage.objects;
drop policy if exists "Garden Keepers and owners can update BLOOMS photos" on storage.objects;
create policy "Garden Keepers can manage BLOOMS photos"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'blooms-photos'
    and (select public.is_blooms_admin())
  )
  with check (
    bucket_id = 'blooms-photos'
    and (select public.is_blooms_admin())
  );
