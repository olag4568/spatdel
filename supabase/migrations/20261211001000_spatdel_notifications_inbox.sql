begin;
create table if not exists public.spatdel_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('property_review','new_message','community_announcement','system')),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  href text not null default '/account',
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists spatdel_notifications_user_created_idx on public.spatdel_notifications(user_id,created_at desc);
create index if not exists spatdel_notifications_unread_idx on public.spatdel_notifications(user_id,created_at desc) where read_at is null;
alter table public.spatdel_notifications enable row level security;
revoke all on public.spatdel_notifications from anon,authenticated;
grant select on public.spatdel_notifications to authenticated;
grant update(read_at) on public.spatdel_notifications to authenticated;
drop policy if exists "Members can read own notifications" on public.spatdel_notifications;
create policy "Members can read own notifications" on public.spatdel_notifications for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists "Members can mark own notifications read" on public.spatdel_notifications;
create policy "Members can mark own notifications read" on public.spatdel_notifications for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create or replace function public.spatdel_notify_property_review() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient_id uuid; notification_title text; notification_body text;
begin
 if new.approval_status is not distinct from old.approval_status then return new; end if;
 recipient_id:=coalesce(new.submitted_by,new.owner_id);
 if recipient_id is null then return new; end if;
 if new.approval_status='approved' then
  notification_title:='Your property listing is approved';
  notification_body:=coalesce(nullif(btrim(new.title),''),'Your property')||' is now approved and can appear in property browsing.';
 elsif new.approval_status='rejected' then
  notification_title:='Your property listing was not approved';
  notification_body:=coalesce(nullif(btrim(new.review_note),''),'Please review the feedback on your listing and make the required changes.');
 elsif new.approval_status='changes_requested' then
  notification_title:='Changes requested on your property';
  notification_body:=coalesce(nullif(btrim(new.review_note),''),'Please update your listing and resubmit it for review.');
 else return new;
 end if;
 insert into public.spatdel_notifications(user_id,type,title,body,href,metadata)
 values(recipient_id,'property_review',notification_title,notification_body,'/my-properties',jsonb_build_object('property_id',new.id,'approval_status',new.approval_status));
 return new;
end; $$;
drop trigger if exists spatdel_property_review_notification on public.properties;
create trigger spatdel_property_review_notification after update of approval_status on public.properties for each row when(old.approval_status is distinct from new.approval_status) execute function public.spatdel_notify_property_review();
create or replace function public.spatdel_notify_chat_message() returns trigger language plpgsql security definer set search_path='' as $$
declare chat_property_id uuid; sender_name text;
begin
 select c.property_id into chat_property_id from public.spatdel_chat_conversations c where c.id=new.conversation_id;
 select coalesce(nullif(btrim(p.full_name),''),'A SPATDEL member') into sender_name from public.profiles p where p.id=new.sender_id;
 insert into public.spatdel_notifications(user_id,type,title,body,href,metadata)
 select participant.user_id,'new_message','New message from '||sender_name,left(new.body,180),'/messages',
 jsonb_build_object('conversation_id',new.conversation_id,'message_id',new.id,'property_id',chat_property_id)
 from public.spatdel_chat_participants participant
 where participant.conversation_id=new.conversation_id and participant.user_id<>new.sender_id;
 return new;
end; $$;
drop trigger if exists spatdel_chat_message_notification on public.spatdel_chat_messages;
create trigger spatdel_chat_message_notification after insert on public.spatdel_chat_messages for each row execute function public.spatdel_notify_chat_message();
revoke all on function public.spatdel_notify_property_review() from public,anon,authenticated;
revoke all on function public.spatdel_notify_chat_message() from public,anon,authenticated;
commit;