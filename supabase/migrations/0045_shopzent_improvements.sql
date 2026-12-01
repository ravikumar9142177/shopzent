-- SHOPZENT 0045: Smart search, per-product minimum quantity, payment gateway registry, and demo records.
-- Idempotent and additive: existing data and code keep working.

create extension if not exists pg_trgm;

alter table public.products
  add column if not exists minimum_order_enabled boolean not null default false,
  add column if not exists minimum_order_qty integer not null default 1,
  add column if not exists minimum_order_tiers jsonb not null default '[]'::jsonb,
  add column if not exists search_aliases text[] not null default '{}';

alter table public.products drop constraint if exists products_minimum_order_qty_check;
alter table public.products add constraint products_minimum_order_qty_check
  check (minimum_order_qty between 1 and 20);

create or replace function public._products_minimum_order_guard()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.minimum_order_enabled and new.minimum_order_qty < 1 then
    raise exception 'invalid_minimum_order_quantity';
  end if;
  if new.minimum_order_tiers is null then new.minimum_order_tiers := '[]'::jsonb; end if;
  if jsonb_typeof(new.minimum_order_tiers) <> 'array' then
    raise exception 'invalid_minimum_order_tiers';
  end if;
  return new;
end $$;

drop trigger if exists products_minimum_order_guard on public.products;
create trigger products_minimum_order_guard before insert or update on public.products
  for each row execute function public._products_minimum_order_guard();

create or replace function public._order_item_minimum_quantity_guard()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare v product minimum_order enabled?; begin
  if not exists (select 1 from public.products p where p.id = new.product_id and p.minimum_order_enabled) then return new; end;
  select minimum_order_qty into v from public.products where id = new.product_id;
  if new.qty < v then raise exception 'minimum_order_quantity' using detail = v::text; end if;
  return new;
end $$;
