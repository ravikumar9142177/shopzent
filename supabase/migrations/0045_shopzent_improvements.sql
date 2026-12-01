-- SHOPZENT 0045: additive commerce foundations. Apply after 0044.
-- Provider secret keys are deliberately NOT stored in site_settings or public tables.

create extension if not exists pg_trgm;

alter table public.products
  add column if not exists minimum_order_enabled boolean not null default false,
  add column if not exists minimum_order_qty integer not null default 1,
  add column if not exists minimum_order_tiers jsonb not null default '[]'::jsonb,
  add column if not exists search_aliases text[] not null default '{}';

alter table public.products drop constraint if exists products_minimum_order_qty_check;
alter table public.products add constraint products_minimum_order_qty_check
  check (minimum_order_qty between 1 and 20);
create index if not exists products_name_trgm_idx on public.products using gin (name gin_trgm_ops);
create index if not exists products_search_aliases_idx on public.products using gin (search_aliases);

create or replace function public._products_minimum_order_guard()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.minimum_order_qty is null or new.minimum_order_qty not between 1 and 20 then
    raise exception 'invalid_minimum_order_quantity';
  end if;
  if new.minimum_order_tiers is null then new.minimum_order_tiers := '[]'::jsonb; end if;
  if jsonb_typeof(new.minimum_order_tiers) <> 'array' or jsonb_array_length(new.minimum_order_tiers) > 20 then
    raise exception 'invalid_minimum_order_tiers';
  end if;
  return new;
end $$;
drop trigger if exists products_minimum_order_guard on public.products;
create trigger products_minimum_order_guard before insert or update on public.products
  for each row execute function public._products_minimum_order_guard();

-- Enforce product minimums within the create_order transaction. Any violation
-- aborts the order and all related writes; browser-side validation is not trusted.
create or replace function public._order_item_minimum_quantity_guard()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare v_min integer; v_on boolean;
begin
  select minimum_order_enabled, minimum_order_qty into v_on, v_min
    from public.products where id = new.product_id;
  if found and coalesce(v_on, false) and new.qty < coalesce(v_min, 1) then
    raise exception 'minimum_order_quantity' using detail = v_min::text;
  end if;
  return new;
end $$;
drop trigger if exists order_item_minimum_quantity_guard on public.order_items;
create trigger order_item_minimum_quantity_guard before insert or update of product_id, qty on public.order_items
  for each row execute function public._order_item_minimum_quantity_guard();

-- Non-secret gateway metadata only. Real provider credentials belong in
-- Supabase Edge Function secrets and require signed webhook verification.
create table if not exists public.payment_gateways (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  provider text not null check (provider in ('razorpay','cashfree','upi','qr','custom')),
  enabled boolean not null default false,
  is_default boolean not null default false,
  environment text not null default 'test' check (environment in ('test','live')),
  public_config jsonb not null default '{}'::jsonb check (jsonb_typeof(public_config) = 'object'),
  secret_ref text check (secret_ref is null or char_length(secret_ref) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payment_gateways enable row level security;
drop policy if exists payment_gateways_admin_all on public.payment_gateways;
create policy payment_gateways_admin_all on public.payment_gateways for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.payment_gateways from anon, authenticated;
grant select, insert, update, delete on public.payment_gateways to authenticated;
create unique index if not exists payment_gateways_one_default_idx on public.payment_gateways (is_default) where is_default;

-- Demo data is isolated from live customer, order, review and revenue tables.
create table if not exists public.demo_users (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 2 and 120),
  demo_email text not null unique check (demo_email like '%@example.test'),
  demo_phone text not null unique check (demo_phone ~ '^000000[0-9]{4}$'),
  demo_data jsonb not null default '{}'::jsonb check (jsonb_typeof(demo_data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.demo_orders (
  id uuid primary key default gen_random_uuid(),
  demo_user_id uuid references public.demo_users(id) on delete set null,
  status text not null check (status in ('new','processing','shipped','delivered','cancelled')),
  amount numeric(12,2) not null default 0 check (amount >= 0),
  demo_data jsonb not null default '{}'::jsonb check (jsonb_typeof(demo_data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.demo_reviews (
  id uuid primary key default gen_random_uuid(),
  demo_user_id uuid references public.demo_users(id) on delete set null,
  product_name text not null,
  display_name text not null,
  body text not null,
  rating smallint not null check (rating between 1 and 5),
  photo_url text check (photo_url is null or photo_url ~ '^https://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.demo_users enable row level security;
alter table public.demo_orders enable row level security;
alter table public.demo_reviews enable row level security;
drop policy if exists demo_users_admin_all on public.demo_users;
drop policy if exists demo_orders_admin_all on public.demo_orders;
drop policy if exists demo_reviews_admin_all on public.demo_reviews;
create policy demo_users_admin_all on public.demo_users for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy demo_orders_admin_all on public.demo_orders for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy demo_reviews_admin_all on public.demo_reviews for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.demo_users, public.demo_orders, public.demo_reviews from anon, authenticated;
grant select, insert, update, delete on public.demo_users, public.demo_orders, public.demo_reviews to authenticated;

-- Initial demo fixtures are visibly fake: reserved domains and non-routable numbers.
insert into public.demo_users (display_name, demo_email, demo_phone)
select 'Demo User ' || lpad(n::text, 3, '0'), 'demo-user-' || lpad(n::text, 3, '0') || '@example.test', '000000' || lpad(n::text, 4, '0')
from generate_series(1,160) as n
where not exists (select 1 from public.demo_users);

insert into public.demo_orders (status, amount, demo_data)
select 'delivered', 54976, '{"label":"Initial demo total only; not real revenue"}'::jsonb
where not exists (select 1 from public.demo_orders);

insert into public.site_settings (key, value, is_public)
values ('demo_orders_summary', '{"delivered_amount":54976}'::jsonb, false)
on conflict (key) do nothing;
