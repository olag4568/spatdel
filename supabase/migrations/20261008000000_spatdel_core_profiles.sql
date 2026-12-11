-- SPATDEL core profile and authentication foundation.
-- Apply before the existing feature migrations in supabase/migrations.

begin;

-- New public-schema objects must opt in to API access explicitly.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 80),
  email text,
  role text not null default 'tenant'
    check (role in ('tenant', 'agent', 'landlord', 'chairman', 'admin')),
  username text unique
    check (username is null or username ~ '^[a-z0-9][a-z0-9_-]{2,23}$'),
  avatar_url text,
  bio text check (bio is null or char_length(bio) <= 280),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 30),
  location text check (location is null or char_length(location) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles(role);
create index if not exists profiles_created_at_idx on public.profiles(created_at desc);

create or replace function public.spatdel_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text;
  clean_area text;
begin
  clean_name := btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  ));

  if char_length(clean_name) < 2 or char_length(clean_name) > 80 then
    raise exception 'A valid full name is required';
  end if;

  clean_area := nullif(btrim(new.raw_user_meta_data ->> 'community_area'), '');

  insert into public.profiles (id, full_name, email, role, location)
  values (
    new.id,
    clean_name,
    new.email,
    'tenant',
    case when clean_area is null then null else left(clean_area, 120) end
  );

  return new;
end;
$$;

revoke all on function public.spatdel_handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_spatdel on auth.users;
create trigger on_auth_user_created_spatdel
after insert on auth.users
for each row execute function public.spatdel_handle_new_user();

create or replace function public.spatdel_sync_auth_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text;
begin
  clean_name := btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  ));

  if clean_name <> '' and (char_length(clean_name) < 2 or char_length(clean_name) > 80) then
    raise exception 'A valid full name is required';
  end if;

  update public.profiles as p
  set
    email = new.email,
    full_name = case when clean_name <> '' then clean_name else p.full_name end
  where p.id = new.id;

  return new;
end;
$$;

revoke all on function public.spatdel_sync_auth_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_updated_spatdel on auth.users;
create trigger on_auth_user_updated_spatdel
after update of email, raw_user_meta_data on auth.users
for each row
when (
  old.email is distinct from new.email
  or old.raw_user_meta_data is distinct from new.raw_user_meta_data
)
execute function public.spatdel_sync_auth_profile();

alter table public.profiles enable row level security;

drop policy if exists "Authenticated members can view profiles" on public.profiles;
create policy "Authenticated members can view profiles"
on public.profiles for select to authenticated
using (true);

revoke all on table public.profiles from public, anon, authenticated;
grant select (id, full_name, role, username, avatar_url, bio, created_at)
on table public.profiles to authenticated;

commit;
