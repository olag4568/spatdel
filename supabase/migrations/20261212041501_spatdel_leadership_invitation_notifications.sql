-- Add community leadership invitation notifications and member inbox RPC.

alter table public.spatdel_notifications
  drop constraint if exists spatdel_notifications_type_check;
alter table public.spatdel_notifications
  add constraint spatdel_notifications_type_check
  check (type = any (array[
    'property_review','new_message','community_announcement','leadership_invitation','system'
  ]));

create or replace function public.spatdel_get_my_leadership_invitations()
returns table (
  appointment_id uuid,
  community_id uuid,
  community_name text,
  position_key text,
  position_title text,
  status text,
  invitation_note text,
  invited_at timestamptz,
  invited_by_name text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'You must be signed in.'; end if;
  return query
  select a.id,a.community_id,c.name,a.position_key,a.position_title,a.status,
         a.invitation_note,a.invited_at,p.full_name
  from public.community_leadership_appointments a
  join public.communities c on c.id=a.community_id
  join public.profiles p on p.id=a.invited_by
  where a.member_id=auth.uid()
    and a.status in ('invited','active','declined','revoked')
  order by a.invited_at desc;
end;
$$;

create or replace function public.spatdel_chairman_invite_team_member(
  p_community_id uuid,p_member_id uuid,p_position_key text,p_invitation_note text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  selected_title text;
  community_label text;
  new_appointment_id uuid;
begin
  if actor_id is null then raise exception 'You must be signed in.'; end if;
  if not public.spatdel_chairs_community(p_community_id) then
    raise exception 'Only the assigned community chairman can invite team members.';
  end if;
  if p_member_id=actor_id then raise exception 'You cannot appoint yourself as a subordinate.'; end if;
  select c.name into community_label from public.communities c
  where c.id=p_community_id and c.status='active';
  if not found then raise exception 'This community is not active.'; end if;
  if not exists (
    select 1 from public.community_memberships cm
    join public.profiles p on p.id=cm.member_id
    where cm.community_id=p_community_id and cm.member_id=p_member_id
      and cm.status='active' and p.role not in ('admin','chairman')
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
    else null end;
  if selected_title is null then raise exception 'Choose a valid leadership position.'; end if;
  insert into public.community_leadership_appointments (
    community_id,member_id,position_key,position_title,status,invited_by,invitation_note
  ) values (
    p_community_id,p_member_id,p_position_key,selected_title,'invited',actor_id,
    nullif(trim(coalesce(p_invitation_note,'')),'')
  ) returning id into new_appointment_id;

  insert into public.spatdel_notifications (user_id,type,title,body,href,metadata)
  values (
    p_member_id,'leadership_invitation','Community leadership invitation',
    'You have been invited to serve as ' || selected_title || ' in ' || community_label || '.',
    '/leadership-invitations',
    jsonb_build_object('appointment_id',new_appointment_id,'community_id',p_community_id)
  );
  return new_appointment_id;
exception when unique_violation then
  raise exception 'This member or leadership position already has a pending or active appointment.';
end;
$$;

create or replace function public.spatdel_respond_leadership_invitation(
  p_appointment_id uuid,p_accept boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  invitation_row public.community_leadership_appointments%rowtype;
  community_label text;
  member_label text;
begin
  if auth.uid() is null then raise exception 'You must be signed in.'; end if;
  select a.* into invitation_row from public.community_leadership_appointments a
  where a.id=p_appointment_id for update;
  if not found or invitation_row.member_id<>auth.uid() then
    raise exception 'This leadership invitation was not found for your account.';
  end if;
  if invitation_row.status<>'invited' then
    raise exception 'This invitation has already been answered or withdrawn.';
  end if;
  if p_accept and not exists (
    select 1 from public.community_memberships cm
    where cm.community_id=invitation_row.community_id
      and cm.member_id=auth.uid() and cm.status='active'
  ) then
    raise exception 'You must remain an active community member to accept this appointment.';
  end if;
  update public.community_leadership_appointments
  set status=case when p_accept then 'active' else 'declined' end,
      responded_at=now(),updated_at=now()
  where id=p_appointment_id;
  select c.name into community_label from public.communities c where c.id=invitation_row.community_id;
  select p.full_name into member_label from public.profiles p where p.id=auth.uid();
  insert into public.spatdel_notifications (user_id,type,title,body,href,metadata)
  values (
    invitation_row.invited_by,'leadership_invitation',
    case when p_accept then 'Leadership invitation accepted' else 'Leadership invitation declined' end,
    coalesce(member_label,'A community member') || case when p_accept then ' accepted the ' else ' declined the ' end
      || invitation_row.position_title || ' invitation for ' || coalesce(community_label,'your community') || '.',
    '/chairman/leadership',
    jsonb_build_object('appointment_id',p_appointment_id,'community_id',invitation_row.community_id)
  );
end;
$$;

create or replace function public.spatdel_chairman_revoke_team_appointment(p_appointment_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  appointment_row public.community_leadership_appointments%rowtype;
  community_label text;
begin
  if actor_id is null then raise exception 'You must be signed in.'; end if;
  select a.* into appointment_row from public.community_leadership_appointments a
  where a.id=p_appointment_id for update;
  if not found then raise exception 'The leadership appointment could not be found.'; end if;
  if not public.spatdel_is_admin()
     and not public.spatdel_chairs_community(appointment_row.community_id) then
    raise exception 'You are not authorised to revoke this appointment.';
  end if;
  if appointment_row.status not in ('invited','active') then
    raise exception 'Only pending or active appointments can be revoked.';
  end if;
  update public.community_leadership_appointments
  set status='revoked',revoked_by=actor_id,revoked_at=now(),updated_at=now()
  where id=p_appointment_id;
  select c.name into community_label from public.communities c where c.id=appointment_row.community_id;
  insert into public.spatdel_notifications (user_id,type,title,body,href,metadata)
  values (
    appointment_row.member_id,'leadership_invitation','Leadership appointment withdrawn',
    'Your ' || appointment_row.position_title || ' appointment for ' || coalesce(community_label,'the community') || ' has been withdrawn.',
    '/leadership-invitations',
    jsonb_build_object('appointment_id',p_appointment_id,'community_id',appointment_row.community_id)
  );
end;
$$;

revoke all on function public.spatdel_get_my_leadership_invitations() from public,anon;
grant execute on function public.spatdel_get_my_leadership_invitations() to authenticated;