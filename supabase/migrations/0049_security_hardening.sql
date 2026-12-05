-- 0049: harden internal RPC permissions and pin remaining helper search paths.
create policy demo_customers_no_direct_access on public.demo_customers for all to anon, authenticated using (false) with check (false);
create policy demo_orders_no_direct_access on public.demo_orders for all to anon, authenticated using (false) with check (false);
create policy demo_reviews_no_direct_access on public.demo_reviews for all to anon, authenticated using (false) with check (false);

revoke all on function public._cancel_penalty() from public, anon, authenticated;
revoke all on function public._order_guard() from public, anon, authenticated;
revoke all on function public._owner_id() from public, anon;
grant execute on function public._owner_id() to authenticated;
revoke all on function public._profiles_phone() from public, anon;
grant execute on function public._profiles_phone() to authenticated;

revoke all on function public.admin_rupee_overview() from public, anon;
grant execute on function public.admin_rupee_overview() to authenticated;
revoke all on function public.current_aal() from public, anon;
grant execute on function public.current_aal() to authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.is_staff_aal1() from public, anon;
grant execute on function public.is_staff_aal1() to authenticated;
revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated;
revoke all on function public.log_security_event(text, text, jsonb) from public, anon;
grant execute on function public.log_security_event(text, text, jsonb) to authenticated;
revoke all on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

alter function public._sev_rank(text) set search_path = public, pg_temp;
alter function public._looks_malicious(text) set search_path = public, pg_temp;
alter function public._clean_reason(text, text) set search_path = public, pg_temp;
alter function public._festival_text(jsonb, text, integer) set search_path = public, pg_temp;
alter function public._rand_coupon_code() set search_path = public, pg_temp;
notify pgrst, 'reload schema';
