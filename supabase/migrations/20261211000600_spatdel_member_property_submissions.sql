-- Allow every authenticated SPATDEL member to submit a property for admin review.
-- New signups remain standard tenant/member profiles; no role upgrade is required.

begin;

drop policy if exists "Agents and landlords can submit properties" on public.properties;
drop policy if exists "Agents and landlords can submit pending properties" on public.properties;
drop policy if exists "Members can submit pending properties" on public.properties;
create policy "Members can submit pending properties"
on public.properties for insert to authenticated
with check (
  submitted_by = (select auth.uid())
  and verified is false
  and approval_status = 'pending'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('tenant', 'agent', 'landlord', 'chairman')
  )
);

drop policy if exists "Agents and landlords upload their own property images" on storage.objects;
drop policy if exists "Members upload their own property images" on storage.objects;
create policy "Members upload their own property images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'property-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('tenant', 'agent', 'landlord', 'chairman')
  )
);

commit;
