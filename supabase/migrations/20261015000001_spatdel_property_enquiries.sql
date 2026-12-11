-- SPATDEL property enquiry and message tables.
-- Apply after the chat foundation migration and before property-enquiry access policies.

begin;

create table if not exists public.property_enquiries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  tenant_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 1 and 120),
  message text not null check (char_length(btrim(message)) between 10 and 1000),
  status text not null default 'pending'
    check (status in ('pending', 'responded', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists property_enquiries_property_created_idx
  on public.property_enquiries(property_id, created_at desc);
create index if not exists property_enquiries_tenant_created_idx
  on public.property_enquiries(tenant_id, created_at desc);

create table if not exists public.property_messages (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.property_enquiries(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists property_messages_enquiry_created_idx
  on public.property_messages(enquiry_id, created_at asc);

alter table public.property_enquiries enable row level security;
alter table public.property_messages enable row level security;

drop policy if exists "Tenants can view their own property enquiries" on public.property_enquiries;
create policy "Tenants can view their own property enquiries"
on public.property_enquiries for select to authenticated
using (tenant_id = (select auth.uid()));

drop policy if exists "Tenants can create enquiries for approved properties" on public.property_enquiries;
create policy "Tenants can create enquiries for approved properties"
on public.property_enquiries for insert to authenticated
with check (
  tenant_id = (select auth.uid())
  and exists (
    select 1
    from public.properties p
    where p.id = property_id
      and p.verified is true
      and p.approval_status = 'approved'
      and coalesce(p.owner_id, p.submitted_by) is distinct from (select auth.uid())
  )
);

revoke all on table public.property_enquiries from public, anon, authenticated;
revoke all on table public.property_messages from public, anon, authenticated;
grant select, insert on table public.property_enquiries to authenticated;
grant update (status) on table public.property_enquiries to authenticated;
grant select, insert on table public.property_messages to authenticated;

commit;
