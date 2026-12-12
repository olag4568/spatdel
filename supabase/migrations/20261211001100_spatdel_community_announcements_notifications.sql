-- Community announcements are public notices for signed-in users when the
-- community is active. Drafts remain visible only to admins and assigned chairs.
begin;

drop policy if exists "Community announcement visibility" on public.community_announcements;
create policy "Community announcement visibility" on public.community_announcements
for select to authenticated
using (
  public.spatdel_is_admin()
  or public.spatdel_chairs_community(community_id)
  or (
    published = true
    and exists (
      select 1 from public.communities c
      where c.id = community_id and c.status = 'active'
    )
  )
);

create or replace function public.spatdel_notify_community_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  should_notify boolean := false;
  community_name text;
  announcement_title text;
begin
  if tg_op = 'INSERT' then
    should_notify := new.published;
  else
    should_notify := new.published and (old.published = false);
  end if;

  if not should_notify then
    return new;
  end if;

  select c.name into community_name
  from public.communities c
  where c.id = new.community_id;

  announcement_title := coalesce(nullif(btrim(new.title), ''), 'Community announcement');

  insert into public.spatdel_notifications(user_id, type, title, body, href, metadata)
  select cm.member_id,
         'community_announcement',
         announcement_title,
         left(coalesce(nullif(btrim(new.body), ''), 'A new notice has been published in your community.'), 500),
         '/community/announcements',
         jsonb_build_object('announcement_id', new.id, 'community_id', new.community_id, 'community_name', community_name)
  from public.community_memberships cm
  where cm.community_id = new.community_id
    and cm.status = 'active'
    and cm.member_id <> new.author_id
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists spatdel_community_announcement_notification on public.community_announcements;
create trigger spatdel_community_announcement_notification
after insert or update of published on public.community_announcements
for each row execute function public.spatdel_notify_community_announcement();

revoke all on function public.spatdel_notify_community_announcement() from public, anon, authenticated;

commit;
