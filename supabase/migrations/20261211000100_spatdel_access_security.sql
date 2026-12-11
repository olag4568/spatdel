-- SPATDEL least-privilege grants and protected data RPCs.
-- Apply after all existing feature migrations.

begin;

create or replace function public.spatdel_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'admin'
    );
$$;

revoke all on function public.spatdel_is_admin() from public, anon;
grant execute on function public.spatdel_is_admin() to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.spatdel_is_admin();
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function public.spatdel_get_my_property_reviews()
returns table (
  id uuid,
  title text,
  price text,
  location text,
  approval_status text,
  created_at timestamptz,
  review_note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null then
    raise exception 'You must be signed in to view your property submissions.';
  end if;

  return query
  select p.id, p.title, p.price, p.location, p.approval_status, p.created_at, p.review_note
  from public.properties p
  where p.submitted_by = actor_id or p.owner_id = actor_id
  order by p.created_at desc;
end;
$$;

create or replace function public.spatdel_admin_get_properties()
returns table (
  id uuid,
  title text,
  price text,
  beds integer,
  baths integer,
  sqm text,
  image text,
  images text[],
  flood text,
  power text,
  verified boolean,
  approval_status text,
  submitted_by uuid,
  owner_id uuid,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  location text,
  type text,
  listing_purpose text,
  flood_risk text,
  power_hours text,
  description text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.spatdel_is_admin() then
    raise exception 'Administrator access is required.';
  end if;

  return query
  select
    p.id, p.title, p.price, p.beds, p.baths, p.sqm, p.image, p.images,
    p.flood, p.power, p.verified, p.approval_status, p.submitted_by,
    p.owner_id, p.reviewed_by, p.reviewed_at, p.review_note, p.location,
    p.type, p.listing_purpose, p.flood_risk, p.power_hours, p.description,
    p.created_at
  from public.properties p
  order by p.created_at desc;
end;
$$;

create or replace function public.spatdel_get_property_contact(p_property_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  contact_id uuid;
begin
  if actor_id is null then
    raise exception 'You must be signed in to contact a property representative.';
  end if;

  select coalesce(p.owner_id, p.submitted_by)
  into contact_id
  from public.properties p
  where p.id = p_property_id
    and p.verified is true
    and p.approval_status = 'approved';

  return contact_id;
end;
$$;

create or replace function public.spatdel_admin_get_profiles()
returns table (
  id uuid,
  full_name text,
  email text,
  role text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.spatdel_is_admin() then
    raise exception 'Administrator access is required.';
  end if;

  return query
  select p.id, p.full_name, p.email, p.role, p.created_at
  from public.profiles p
  order by p.created_at desc;
end;
$$;

create or replace function public.spatdel_admin_update_user_role(
  target_user_id uuid,
  new_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null or not public.spatdel_is_admin() then
    raise exception 'Administrator access is required.';
  end if;

  if target_user_id is null
    or new_role not in ('tenant', 'agent', 'landlord', 'chairman', 'admin')
  then
    raise exception 'A valid user and role are required.';
  end if;

  if target_user_id = actor_id then
    raise exception 'You cannot change your own administrator role.';
  end if;

  update public.profiles
  set role = new_role
  where id = target_user_id;

  if not found then
    raise exception 'The selected profile was not found.';
  end if;
end;
$$;

revoke all on function public.spatdel_get_my_property_reviews() from public, anon, authenticated;
revoke all on function public.spatdel_admin_get_properties() from public, anon, authenticated;
revoke all on function public.spatdel_get_property_contact(uuid) from public, anon, authenticated;
revoke all on function public.spatdel_admin_get_profiles() from public, anon, authenticated;
revoke all on function public.spatdel_admin_update_user_role(uuid, text) from public, anon, authenticated;

grant execute on function public.spatdel_get_my_property_reviews() to authenticated;
grant execute on function public.spatdel_admin_get_properties() to authenticated;
grant execute on function public.spatdel_get_property_contact(uuid) to authenticated;
grant execute on function public.spatdel_admin_get_profiles() to authenticated;
grant execute on function public.spatdel_admin_update_user_role(uuid, text) to authenticated;

-- Profiles: authenticated members may read only public profile fields.
revoke all on table public.profiles from public, anon, authenticated;
grant select (id, full_name, role, username, avatar_url, bio, created_at)
on table public.profiles to authenticated;

-- Properties: public listings expose no owner, submitter, or moderation-note identifiers.
revoke all on table public.properties from public, anon, authenticated;
grant select (
  id, title, price, beds, baths, sqm, image, images, flood, power,
  verified, location, type, listing_purpose, flood_risk, power_hours,
  description, created_at
) on table public.properties to anon, authenticated;
grant select (approval_status) on table public.properties to authenticated;
grant insert (
  title, price, beds, baths, sqm, image, images, flood, flood_risk,
  power, power_hours, location, type, listing_purpose, description,
  submitted_by
) on table public.properties to authenticated;
grant update (
  verified, approval_status, reviewed_by, reviewed_at, review_note
) on table public.properties to authenticated;
grant delete on table public.properties to authenticated;

-- User-owned tables.
revoke all on table public.saved_properties from public, anon, authenticated;
grant select, insert, delete on table public.saved_properties to authenticated;

revoke all on table public.property_enquiries from public, anon, authenticated;
grant select, insert on table public.property_enquiries to authenticated;
grant update (status) on table public.property_enquiries to authenticated;

revoke all on table public.property_messages from public, anon, authenticated;
grant select, insert on table public.property_messages to authenticated;

commit;
