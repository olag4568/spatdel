-- SPATDEL community leadership appointments.
-- Subordinate appointments are community-scoped and require member acceptance.
-- They never change the member's global profiles.role.

create table if not exists public.community_leadership_appointments (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  position_key text not null check (position_key in (
    'vice_chairman',
    'secretary',
    'treasurer',
    'welfare_officer',
    'public_relations_officer',
    'environmental_officer',
    'security_coordinator',
    'youth_coordinator'
  )),
  position_title text not null,
  status text not null default 'invited'
    check (status in ('invited', 'active', 'declined', 'revoked')),
  invited_by uuid not null references public.profiles(id),
  invitation_note text,
  invited_at timestamptz not null default now(),
  responded_at timestamptz,
  revoked_by uuid references public.profiles(id),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists community_leadership_one_open_appointment_per_member
  on public.community_leadership_appointments (community_id, member_id)
  where status in ('invited', 'active');

create unique index if not exists community_leadership_one_open_holder_per_position
  on public.community_leadership_appointments (community_id, position_key)
  where status in ('invited', 'active');

create index if not exists community_leadership_community_status_idx
  on public.community_leadership_appointments (community_id, status, invited_at desc);

create index if not exists community_leadership_member_status_idx
  on public.community_leadership_appointments (member_id, status, invited_at desc);

alter table public.community_leadership_appointments enable row level security;
revoke all on table public.community_leadership_appointments from anon, authenticated;
grant usage on schema public to authenticated;

create or replace function public.spatdel_chairman_list_team(p_community_id uuid)
returns table (
  appointment_id uuid,
  member_id uuid,
  full_name text,
  email text,
  avatar_url text,
  position_key text,
  position_title text,
  status text,
  invitation_note text,
  invited_at timestamptz,
  responded_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  if not public.spatdel_is_admin()
     and not public.spatdel_chairs_community(p_community_id) then
    raise exception 'You are not authorised to view this community leadership team.';
  end if;

  return query
  select a.id, a.member_id, p.full_name, p.email, p.avatar_url,
         a.position_key, a.position_title, a.status, a.invitation_note,
         a.invited_at, a.responded_at
  from public.community_leadership_appointments a
  join public.profiles p on p.id = a.member_id
  where a.community_id = p_community_id
  order by
    case a.status when 'active' then 0 when 'invited' then 1 else 2 end,
    a.position_title,
    p.full_name;
end;
$$;

create or replace function public.spatdel_chairman_list_candidates(p_community_id uuid)
returns table (
  member_id uuid,
  full_name text,
  email text,
  avatar_url text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  if not public.spatdel_is_admin()
     and not public.spatdel_chairs_community(p_community_id) then
    raise exception 'You are not authorised to manage this community leadership team.';
  end if;

  return query
  select p.id, p.full_name, p.email, p.avatar_url
  from public.community_memberships cm
  join public.profiles p on p.id = cm.member_id
  where cm.community_id = p_community_id
    and cm.status = 'active'
    and p.role not in ('admin', 'chairman')
    and p.id <> auth.uid()
    and not exists (
      select 1
      from public.community_leadership_appointments a
      where a.community_id = p_community_id
        and a.member_id = p.id
        and a.status in ('invited', 'active')
    )
  order by p.full_name;
end;
$$;

create or replace function public.spatdel_chairman_invite_team_member(
  p_community_id uuid,
  p_member_id uuid,
  p_position_key text,
  p_invitation_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  selected_title text;
  new_appointment_id uuid;
begin
  if actor_id is null then
    raise exception 'You must be signed in.';
  end if;

  if not public.spatdel_chairs_community(p_community_id) then
    raise exception 'Only the assigned community chairman can invite team members.';
  end if;

  if p_member_id = actor_id then
    raise exception 'You cannot appoint yourself as a subordinate.';
  end if;

  if not exists (
    select 1 from public.communities c
    where c.id = p_community_id and c.status = 'active'
  ) then
    raise exception 'This community is not active.';
  end if;

  if not exists (
    select 1
    from public.community_memberships cm
    join public.profiles p on p.id = cm.member_id
    where cm.community_id = p_community_id
      and cm.member_id = p_member_id
      and cm.status = 'active'
      and p.role not in ('admin', 'chairman')
  ) then
    raise exception 'Only active non-administrator community members can be appointed.';
  end if;

  selected_title := case p_position_key
    when 'vice_chairman' then 'Vice Chairman'
    when 'secretary' then 'Secretary'
    when 'treasurer' then 'Treasurer'
    when 'welfare_officer' then 'Welfare Officer'
    when 'public_relations_officer' then 'Public Relations Officer'
    when 'environmental_officer' then 'Environmental Officer'
    when 'security_coordinator' then 'Security Coordinator'
    when 'youth_coordinator' then 'Youth Coordinator'
    else null
  end;

  if selected_title is null then
    raise exception 'Choose a valid leadership position.';
  end if;

  insert into public.community_leadership_appointments (
    community_id, member_id, position_key, position_title,
    status, invited_by, invitation_note
  )
  values (
    p_community_id, p_member_id, p_position_key, selected_title,
    'invited', actor_id, nullif(trim(coalesce(p_invitation_note, '')), '')
  )
  returning id into new_appointment_id;

  return new_appointment_id;
exception
  when unique_violation then
    raise exception 'This member or leadership position already has a pending or active appointment.';
end;
$$;

create or replace function public.spatdel_respond_leadership_invitation(
  p_appointment_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  invitation_row public.community_leadership_appointments%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  select a.* into invitation_row
  from public.community_leadership_appointments a
  where a.id = p_appointment_id
  for update;

  if not found or invitation_row.member_id <> auth.uid() then
    raise exception 'This leadership invitation was not found for your account.';
  end if;

  if invitation_row.status <> 'invited' then
    raise exception 'This invitation has already been answered or withdrawn.';
  end if;

  if p_accept and not exists (
    select 1
    from public.community_memberships cm
    where cm.community_id = invitation_row.community_id
      and cm.member_id = auth.uid()
      and cm.status = 'active'
  ) then
    raise exception 'You must remain an active community member to accept this appointment.';
  end if;

  update public.community_leadership_appointments
  set status = case when p_accept then 'active' else 'declined' end,
      responded_at = now(),
      updated_at = now()
  where id = p_appointment_id;
end;
$$;

create or replace function public.spatdel_chairman_revoke_team_appointment(
  p_appointment_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  appointment_row public.community_leadership_appointments%rowtype;
begin
  if actor_id is null then
    raise exception 'You must be signed in.';
  end if;

  select a.* into appointment_row
  from public.community_leadership_appointments a
  where a.id = p_appointment_id
  for update;

  if not found then
    raise exception 'The leadership appointment could not be found.';
  end if;

  if not public.spatdel_is_admin()
     and not public.spatdel_chairs_community(appointment_row.community_id) then
    raise exception 'You are not authorised to revoke this appointment.';
  end if;

  if appointment_row.status not in ('invited', 'active') then
    raise exception 'Only pending or active appointments can be revoked.';
  end if;

  update public.community_leadership_appointments
  set status = 'revoked',
      revoked_by = actor_id,
      revoked_at = now(),
      updated_at = now()
  where id = p_appointment_id;
end;
$$;

revoke all on function public.spatdel_chairman_list_team(uuid) from public, anon;
revoke all on function public.spatdel_chairman_list_candidates(uuid) from public, anon;
revoke all on function public.spatdel_chairman_invite_team_member(uuid, uuid, text, text) from public, anon;
revoke all on function public.spatdel_respond_leadership_invitation(uuid, boolean) from public, anon;
revoke all on function public.spatdel_chairman_revoke_team_appointment(uuid) from public, anon;

grant execute on function public.spatdel_chairman_list_team(uuid) to authenticated;
grant execute on function public.spatdel_chairman_list_candidates(uuid) to authenticated;
grant execute on function public.spatdel_chairman_invite_team_member(uuid, uuid, text, text) to authenticated;
grant execute on function public.spatdel_respond_leadership_invitation(uuid, boolean) to authenticated;
grant execute on function public.spatdel_chairman_revoke_team_appointment(uuid) to authenticated;
