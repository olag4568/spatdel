-- Allow signed-in members to request membership without granting direct INSERT access.
-- Requests enter the pending state and must be approved by an administrator.

create or replace function public.spatdel_request_community_membership(target_community_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  requesting_user_id uuid := auth.uid();
  existing_status text;
begin
  if requesting_user_id is null then
    raise exception 'You must be signed in to request community membership.';
  end if;

  if not exists (
    select 1 from public.communities c
    where c.id = target_community_id and c.status = 'active'
  ) then
    raise exception 'This community is not currently accepting membership requests.';
  end if;

  select cm.status into existing_status
  from public.community_memberships cm
  where cm.community_id = target_community_id and cm.member_id = requesting_user_id;

  if existing_status = 'active' then
    return 'already_member';
  elsif existing_status = 'pending' then
    return 'already_pending';
  elsif existing_status = 'suspended' then
    raise exception 'Your membership is suspended. Contact a community administrator.';
  end if;

  insert into public.community_memberships (community_id, member_id, status)
  values (target_community_id, requesting_user_id, 'pending');

  return 'request_submitted';
end;
$$;

revoke all on function public.spatdel_request_community_membership(uuid) from public;
revoke all on function public.spatdel_request_community_membership(uuid) from anon;
grant execute on function public.spatdel_request_community_membership(uuid) to authenticated;
