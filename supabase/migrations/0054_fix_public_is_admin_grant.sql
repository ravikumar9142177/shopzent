-- 0054: allow anon role to evaluate SECURITY DEFINER is_admin() inside public SELECT RLS policies
-- (returns false for unauthenticated users; restores public storefront read after 0049 revoked anon execute).
grant execute on function public.is_admin() to anon;
notify pgrst, 'reload schema';
