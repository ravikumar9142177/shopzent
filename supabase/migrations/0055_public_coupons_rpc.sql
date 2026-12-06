-- 0055: safe read-only RPC returning ONLY active public coupons for 3D Coupon Cards.
drop function if exists public.public_coupons();
create function public.public_coupons()
returns table (
  code text,
  discount_type text,
  discount_value numeric,
  min_order numeric,
  max_discount numeric,
  expires_at timestamptz,
  show_until timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.code, c.discount_type, c.discount_value, c.min_order, c.max_discount, c.expires_at, c.show_until
  from public.coupons c
  where c.active = true
    and coalesce(c.is_public, false) = true
    and (c.expires_at is null or c.expires_at > now())
    and (c.show_until is null or c.show_until > now())
  order by c.discount_value desc, c.code asc
  limit 20;
$$;
revoke all on function public.public_coupons() from public;
grant execute on function public.public_coupons() to anon, authenticated;
notify pgrst, 'reload schema';
