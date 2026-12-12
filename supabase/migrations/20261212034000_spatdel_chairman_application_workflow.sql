-- SPATDEL chairman application workflow.
-- Members apply after joining a community; administrators review and appoint atomically.

alter table public.chairman_applications
  add column if not exists community_id uuid references public.communities(id) on delete set null,
  add column if not exists phone text,
  add column if not exists leadership_experience text,
  add column if not exists improvement_plan text,
  add column if not exists declaration_accepted boolean not null default false;

create index if not exists chairman_applications_community_status_idx
  on public.chairman_applications (community_id, status, created_at desc);

create or replace function public.spatdel_submit_chairman_application(
  target_community_id uuid,
  applicant_phone text,
  application_reason text,
  applicant_experience text,
  proposed_improvements text,
  declaration_accepted boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  selected_community public.communities%rowtype;
  existing_status text;
  application_id uuid;
begin
  if actor_id is null then
    raise exception 'You must be signed in to apply.';
  end if;

  if coalesce(length(trim(applicant_phone)), 0) < 7
     or coalesce(length(trim(applicant_phone)), 0) > 30 then
    raise exception 'Enter a valid contact phone number.';
  end if;

  if coalesce(length(trim(application_reason)), 0) < 20 then
    raise exception 'Please explain why you want to become chairman (at least 20 characters).';
  end if;

  if coalesce(length(trim(proposed_improvements)), 0) < 20 then
    raise exception 'Please describe how you would improve the community (at least 20 characters).';
  end if;

  if declaration_accepted is distinct from true then
    raise exception 'You must confirm that the information provided is accurate.';
  end if;

  select c.* into selected_community
  from public.communities c
  where c.id = target_community_id
    and c.status = 'active';

  if not found then
    raise exception 'Choose an active community.';
  end if;

  if not exists (
    select 1
    from public.community_memberships cm
    where cm.community_id = target_community_id
      and cm.member_id = actor_id
      and cm.status = 'active'
  ) then
    raise exception 'You must be an active member of this community before applying.';
  end if;

  if exists (
    select 1 from public.community_chairmen cc
    where cc.community_id = target_community_id
      and cc.chairman_id = actor_id
  ) then
    raise exception 'You are already assigned as chairman of this community.';
  end if;

  select ca.status into existing_status
  from public.chairman_applications ca
  where ca.user_id = actor_id
  for update;

  if existing_status = 'pending' then
    raise exception 'You already have a chairman application awaiting review.';
  elsif existing_status = 'approved' then
    raise exception 'Your chairman application has already been approved.';
  end if;

  insert into public.chairman_applications (
    user_id,
    community_id,
    community_name,
    country,
    state,
    local_government,
    phone,
    reason,
    leadership_experience,
    improvement_plan,
    declaration_accepted,
    status,
    reviewed_by,
    reviewed_at,
    review_note,
    updated_at
  )
  values (
    actor_id,
    selected_community.id,
    selected_community.name,
    selected_community.country,
    coalesce(selected_community.state, ''),
    coalesce(selected_community.local_government, ''),
    trim(applicant_phone),
    trim(application_reason),
    nullif(trim(coalesce(applicant_experience, '')), ''),
    trim(proposed_improvements),
    true,
    'pending',
    null,
    null,
    null,
    now()
  )
  on conflict (user_id) do update
  set community_id = excluded.community_id,
      community_name = excluded.community_name,
      country = excluded.country,
      state = excluded.state,
      local_government = excluded.local_government,
      phone = excluded.phone,
      reason = excluded.reason,
      leadership_experience = excluded.leadership_experience,
      improvement_plan = excluded.improvement_plan,
      declaration_accepted = true,
      status = 'pending',
      reviewed_by = null,
      reviewed_at = null,
      review_note = null,
      updated_at = now()
  where public.chairman_applications.status = 'rejected'
  returning id into application_id;

  if application_id is null then
    raise exception 'Your application could not be submitted. Please refresh and try again.';
  end if;

  return application_id;
end;
$$;

create or replace function public.spatdel_admin_review_chairman_application(
  target_application_id uuid,
  target_community_id uuid,
  decision text,
  admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  application_row public.chairman_applications%rowtype;
  selected_community public.communities%rowtype;
begin
  if actor_id is null or not public.spatdel_is_admin() then
    raise exception 'Administrator access is required.';
  end if;

  if decision not in ('approved', 'rejected') then
    raise exception 'Choose a valid application decision.';
  end if;

  select ca.* into application_row
  from public.chairman_applications ca
  where ca.id = target_application_id
  for update;

  if not found then
    raise exception 'The chairman application could not be found.';
  end if;

  if application_row.status <> 'pending' then
    raise exception 'This application has already been reviewed.';
  end if;

  if decision = 'approved' then
    select c.* into selected_community
    from public.communities c
    where c.id = target_community_id
      and c.status = 'active';

    if not found then
      raise exception 'Choose an active community before approving.';
    end if;

    if application_row.community_id is not null
       and application_row.community_id <> selected_community.id then
      raise exception 'The selected community does not match the applicant\'s requested community.';
    end if;

    if lower(trim(coalesce(selected_community.country, ''))) <> lower(trim(coalesce(application_row.country, '')))
       or lower(trim(coalesce(selected_community.state, ''))) <> lower(trim(coalesce(application_row.state, '')))
       or lower(trim(coalesce(selected_community.local_government, ''))) <> lower(trim(coalesce(application_row.local_government, ''))) then
      raise exception 'The selected community location does not match the application.';
    end if;

    if not exists (
      select 1
      from public.community_memberships cm
      where cm.community_id = selected_community.id
        and cm.member_id = application_row.user_id
        and cm.status = 'active'
    ) then
      raise exception 'The applicant must remain an active member of the selected community.';
    end if;

    update public.profiles
    set role = 'chairman'
    where id = application_row.user_id
      and role <> 'admin';

    insert into public.community_chairmen (community_id, chairman_id, assigned_by)
    values (selected_community.id, application_row.user_id, actor_id)
    on conflict (community_id, chairman_id) do nothing;
  end if;

  update public.chairman_applications
  set status = decision,
      reviewed_by = actor_id,
      reviewed_at = now(),
      review_note = nullif(trim(coalesce(admin_note, '')), ''),
      updated_at = now()
  where id = target_application_id;
end;
$$;

revoke all on function public.spatdel_submit_chairman_application(uuid, text, text, text, text, boolean) from public;
revoke all on function public.spatdel_admin_review_chairman_application(uuid, uuid, text, text) from public;
grant execute on function public.spatdel_submit_chairman_application(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.spatdel_admin_review_chairman_application(uuid, uuid, text, text) to authenticated;
