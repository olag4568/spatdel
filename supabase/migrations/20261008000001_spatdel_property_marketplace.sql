-- SPATDEL property marketplace foundation.
-- Apply after core profiles and before the existing feature migrations.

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

-- Compatibility helper used by the existing property-enquiry policy migration.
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

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  price text not null,
  beds integer not null default 0 check (beds >= 0),
  baths integer not null default 0 check (baths >= 0),
  sqm text not null default 'Not specified',
  image text not null default '',
  images text[] not null default '{}',
  flood text not null default 'Not specified',
  flood_risk text,
  power text not null default 'Not specified',
  power_hours text,
  verified boolean not null default false,
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected', 'changes_requested')),
  submitted_by uuid references public.profiles(id) on delete set null,
  owner_id uuid references public.profiles(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  location text not null,
  type text not null,
  listing_purpose text not null default 'rent'
    check (listing_purpose in ('rent', 'sale')),
  description text,
  created_at timestamptz not null default now()
);

create index if not exists properties_created_at_idx
  on public.properties(created_at desc);
create index if not exists properties_approval_status_created_idx
  on public.properties(approval_status, created_at desc);
create index if not exists properties_submitted_by_idx
  on public.properties(submitted_by);
create index if not exists properties_owner_id_idx
  on public.properties(owner_id);

create or replace function public.spatdel_enforce_property_approval()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.spatdel_is_admin() then
    if new.approval_status is null then
      new.approval_status := 'pending';
    end if;

    new.verified := (new.approval_status = 'approved');

    if tg_op = 'UPDATE'
      and (
        new.approval_status is distinct from old.approval_status
        or new.verified is distinct from old.verified
      )
    then
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;
  else
    if tg_op = 'INSERT' then
      new.approval_status := 'pending';
      new.verified := false;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.review_note := null;
    else
      if new.approval_status is distinct from old.approval_status
        or new.verified is distinct from old.verified
        or new.reviewed_by is distinct from old.reviewed_by
        or new.reviewed_at is distinct from old.reviewed_at
        or new.review_note is distinct from old.review_note
      then
        raise exception 'Only SPATDEL administrators can change property review fields';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.spatdel_enforce_property_approval() from public, anon, authenticated;

drop trigger if exists spatdel_enforce_property_approval on public.properties;
create trigger spatdel_enforce_property_approval
before insert or update of verified, approval_status, reviewed_by, reviewed_at, review_note
on public.properties
for each row execute function public.spatdel_enforce_property_approval();

alter table public.properties enable row level security;

drop policy if exists "Public can view approved verified properties" on public.properties;
create policy "Public can view approved verified properties"
on public.properties for select to anon, authenticated
using (verified is true and approval_status = 'approved');

drop policy if exists "Members can view their own property submissions" on public.properties;
create policy "Members can view their own property submissions"
on public.properties for select to authenticated
using (submitted_by = (select auth.uid()) or owner_id = (select auth.uid()));

drop policy if exists "Admins can view all properties" on public.properties;
create policy "Admins can view all properties"
on public.properties for select to authenticated
using (public.spatdel_is_admin());

drop policy if exists "Agents and landlords can submit properties" on public.properties;
create policy "Agents and landlords can submit properties"
on public.properties for insert to authenticated
with check (
  submitted_by = (select auth.uid())
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('agent', 'landlord', 'admin')
  )
);

drop policy if exists "Admins can update properties" on public.properties;
create policy "Admins can update properties"
on public.properties for update to authenticated
using (public.spatdel_is_admin())
with check (public.spatdel_is_admin());

drop policy if exists "Admins can delete properties" on public.properties;
create policy "Admins can delete properties"
on public.properties for delete to authenticated
using (public.spatdel_is_admin());

create table if not exists public.saved_properties (
  user_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, property_id)
);

create index if not exists saved_properties_property_id_idx
  on public.saved_properties(property_id);

alter table public.saved_properties enable row level security;

drop policy if exists "Members can view their saved properties" on public.saved_properties;
create policy "Members can view their saved properties"
on public.saved_properties for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Members can save approved properties" on public.saved_properties;
create policy "Members can save approved properties"
on public.saved_properties for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.properties p
    where p.id = property_id
      and p.verified is true
      and p.approval_status = 'approved'
  )
);

drop policy if exists "Members can remove their saved properties" on public.saved_properties;
create policy "Members can remove their saved properties"
on public.saved_properties for delete to authenticated
using (user_id = (select auth.uid()));

revoke all on table public.properties from public, anon, authenticated;
revoke all on table public.saved_properties from public, anon, authenticated;
grant select, insert, delete on table public.saved_properties to authenticated;

commit;
