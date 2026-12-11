-- SPATDEL follow-up hardening for trigger-only functions and chat membership helper.
begin;

-- Trigger functions are invoked by PostgreSQL triggers, not by browser RPC calls.
revoke all on function public.sp_atdel_backfill_enquiry_chat_history() from public, anon, authenticated;
revoke all on function public.sp_atdel_sync_chat_message_to_enquiry() from public, anon, authenticated;
revoke all on function public.sp_atdel_sync_enquiry_message_to_chat() from public, anon, authenticated;
revoke all on function public.spatdel_create_chairman_application() from public, anon, authenticated;
revoke all on function public.spatdel_enforce_tenant_property_inquiry() from public, anon, authenticated;
revoke all on function public.spatdel_touch_conversation_updated_at() from public, anon, authenticated;

-- This RPC returns only the caller's own profile and must never be available to anon.
revoke all on function public.spatdel_get_my_profile() from public, anon, authenticated;
grant execute on function public.spatdel_get_my_profile() to authenticated;

-- Keep the two-argument helper used by existing RLS policies, but make it
-- impossible for a caller to probe another member's conversation membership.
create or replace function public.spatdel_is_chat_participant(
  target_conversation_id uuid,
  target_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and target_user_id = auth.uid()
    and exists (
      select 1
      from public.spatdel_chat_participants p
      where p.conversation_id = target_conversation_id
        and p.user_id = auth.uid()
    );
$$;

revoke all on function public.spatdel_is_chat_participant(uuid, uuid) from public, anon, authenticated;
grant execute on function public.spatdel_is_chat_participant(uuid, uuid) to authenticated;

commit;
