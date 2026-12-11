-- Allow listing owners to update enquiry workflow/link fields under the existing RLS policy.
begin;
revoke update on table public.property_enquiries from anon, authenticated;
grant update (status, conversation_id) on table public.property_enquiries to authenticated;
commit;
