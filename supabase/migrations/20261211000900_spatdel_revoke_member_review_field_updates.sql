-- Keep moderation fields writable only by the SPATDEL admin workflow.
revoke update (verified, reviewed_by, reviewed_at, review_note)
on public.properties from authenticated;
