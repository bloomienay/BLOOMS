-- BLOOMS Supabase schema
-- Participant sign-in uses NIM + angkatan. Admins are Supabase Auth users
-- explicitly listed in public.admin_users.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  nim text not null check (length(btrim(nim)) between 1 and 32),
  angkatan text not null check (length(btrim(angkatan)) between 1 and 20),
  full_name text not null check (length(btrim(full_name)) > 0),
  place_of_birth text not null check (length(btrim(place_of_birth)) > 0),
  date_of_birth date not null,
  division text not null check (length(btrim(division)) > 0),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now()
);

create unique index if not exists participants_nim_angkatan_normalized_uidx
  on public.participants (upper(btrim(nim)), upper(btrim(angkatan)));

create table if not exists public.participant_login_attempts (
  ip_hash text primary key check (length(ip_hash) = 64),
  window_started_at timestamptz not null default now(),
  attempt_count integer not null check (attempt_count > 0)
);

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

create or replace function public.consume_participant_login_attempt(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_attempt_count integer;
begin
  if p_ip_hash is null or length(p_ip_hash) <> 64 then
    raise exception 'Invalid rate-limit key';
  end if;

  insert into public.participant_login_attempts (ip_hash, window_started_at, attempt_count)
  values (p_ip_hash, now(), 1)
  on conflict (ip_hash) do update
  set
    window_started_at = case
      when public.participant_login_attempts.window_started_at < now() - interval '15 minutes'
        then now()
      else public.participant_login_attempts.window_started_at
    end,
    attempt_count = case
      when public.participant_login_attempts.window_started_at < now() - interval '15 minutes'
        then 1
      else public.participant_login_attempts.attempt_count + 1
    end
  returning attempt_count into current_attempt_count;

  return current_attempt_count <= 8;
end;
$$;

create or replace function public.verify_participant_identity(
  p_nim text,
  p_angkatan text
)
returns table (
  id uuid,
  nim text,
  angkatan text,
  full_name text,
  place_of_birth text,
  date_of_birth date,
  division text
)
language sql
security definer
set search_path = ''
as $$
  select participant.id, participant.nim, participant.angkatan,
    participant.full_name, participant.place_of_birth,
    participant.date_of_birth, participant.division
  from public.participants as participant
  where participant.status = 'active'
    and p_nim is not null
    and p_angkatan is not null
    and length(btrim(p_nim)) between 1 and 32
    and length(btrim(p_angkatan)) between 1 and 20
    and upper(btrim(participant.nim)) = upper(btrim(p_nim))
    and upper(btrim(participant.angkatan)) = upper(btrim(p_angkatan))
  limit 1;
$$;

alter table public.admin_users enable row level security;
alter table public.participants enable row level security;
alter table public.participant_login_attempts enable row level security;

drop policy if exists "Admins can read their own admin record" on public.admin_users;
create policy "Admins can read their own admin record"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Admins can manage participants" on public.participants;
create policy "Admins can manage participants"
  on public.participants for all to authenticated
  using ((select public.is_blooms_admin()))
  with check ((select public.is_blooms_admin()));

revoke all on table public.admin_users from anon, authenticated;
revoke all on table public.participants from anon, authenticated;
revoke all on table public.participant_login_attempts from anon, authenticated;
grant select on table public.admin_users to authenticated;
grant select, insert, update, delete on table public.participants to authenticated;

revoke all on function public.is_blooms_admin() from public, anon;
grant execute on function public.is_blooms_admin() to authenticated;

revoke all on function public.consume_participant_login_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_participant_login_attempt(text) to service_role;

revoke all on function public.verify_participant_identity(text, text) from public, anon, authenticated;
grant execute on function public.verify_participant_identity(text, text) to service_role;

-- Create admin accounts under Authentication -> Users, then add all admins
-- to the allowlist. Add as many rows as needed:
-- insert into public.admin_users (user_id)
-- select id from auth.users where email in ('admin1@example.com', 'admin2@example.com')
-- on conflict (user_id) do nothing;
