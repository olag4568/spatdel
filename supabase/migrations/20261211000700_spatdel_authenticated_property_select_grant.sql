-- Allow authenticated members to query properties while preserving row-level security.
-- RLS policies continue to determine which property rows each user can access.

GRANT SELECT ON TABLE public.properties TO authenticated;
