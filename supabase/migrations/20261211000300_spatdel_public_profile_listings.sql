-- Secure approved property listings on public member profile pages.
begin;

drop function if exists public.spatdel_get_public_profile(uuid);
create function public.spatdel_get_public_profile(target_profile_id uuid)
returns table (
  id uuid,
  full_name text,
  username text,
  bio text,
  avatar_url text,
  role text,
  location text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.username, p.bio, p.avatar_url, p.role::text, p.location
  from public.profiles p
  where p.id = target_profile_id
    and auth.uid() is not null;
$$;

create or replace function public.spatdel_get_public_profile_properties(target_profile_id uuid)
returns table (
  id uuid,
  title text,
  price text,
  location text,
  image text,
  listing_purpose text,
  beds integer,
  baths integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to view member listings.';
  end if;

  return query
  select p.id, p.title, p.price, p.location, p.image, p.listing_purpose, p.beds, p.baths
  from public.properties p
  where p.verified is true
    and p.approval_status = 'approved'
    and (p.submitted_by = target_profile_id or p.owner_id = target_profile_id)
  order by p.created_at desc;
end;
$$;

revoke all on function public.spatdel_get_public_profile(uuid) from public, anon, authenticated;
revoke all on function public.spatdel_get_public_profile_properties(uuid) from public, anon, authenticated;
grant execute on function public.spatdel_get_public_profile(uuid) to authenticated;
grant execute on function public.spatdel_get_public_profile_properties(uuid) to authenticated;

commit;
