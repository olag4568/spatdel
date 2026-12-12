-- Allow signed-in members to read profiles under the existing
-- "Authenticated members can view profiles" row-level security policy.
-- RLS remains enabled; anonymous access is not granted.
GRANT SELECT ON TABLE public.profiles TO authenticated;
