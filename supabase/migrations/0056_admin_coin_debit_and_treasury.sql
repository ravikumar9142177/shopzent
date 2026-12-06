-- 0056: Admin coin debit RPC, route 5 crore monthly coins to Admin Treasury (not shopping account),
-- allow custom festival slugs + per-festival logo/APK icon in admin_set_festival, and seed design_theme & footer_creators.

-- 1) Route monthly 5 crore owner coin mint straight into Admin Treasury (user_id IS NULL, kind='mint'), NOT shopping wallet
create or replace function public.owner_monthly_coins(p_force boolean default false)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ist timestamp := now() at time zone 'Asia/Kolkata';
  v_amt bigint;
  v_idem text := 'admin-treasury-monthly-' || to_char(v_ist, 'YYYY-MM');
begin
  if not p_force and extract(day from v_ist) <> 1 then return 0; end if;
  v_amt := coalesce(public._setting('owner_coins', 'monthly_amount'), '50000000')::bigint;
  if v_amt <= 0 then return 0; end if;
  if exists (select 1 from public.coin_ledger where idempotency_key = v_idem) then
    return 0;
  end if;
  insert into public.coin_ledger (txn_ref, user_id, kind, coins, note, idempotency_key)
  values (public._unique_code('SZCM-', 10, 'public.coin_ledger', 'txn_ref'), null, 'mint', v_amt,
          'Monthly Admin Treasury credit ' || to_char(v_ist, 'YYYY-MM'), v_idem);
  return v_amt;
end;
$$;
revoke all on function public.owner_monthly_coins(boolean) from public, anon, authenticated;

-- 2) Admin Coin Debit RPC: deduct coins from any customer wallet and return them to Admin Treasury
create or replace function public.admin_coin_debit(p_target text, p_coins bigint, p_note text, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prev jsonb;
  v_s public.coin_settings;
  v_uid uuid;
  v_bal bigint;
  v_row public.coin_ledger;
  v_res jsonb;
  v_target text := upper(btrim(coalesce(p_target, '')));
begin
  perform public._require_admin();
  perform public.require_fresh(15);
  p_note := btrim(coalesce(p_note, ''));
  if p_coins is null or p_coins <= 0 then
    raise exception 'invalid_input';
  end if;
  if char_length(p_note) not between 3 and 500 then
    raise exception 'note_required';
  end if;
  v_prev := public._idem_begin('coin_debit', p_idempotency_key);
  if v_prev is not null then
    return v_prev || jsonb_build_object('replayed', true);
  end if;
  select * into v_s from public.coin_settings where id = 1 for update;
  select p.id into v_uid from public.profiles p left join public.wallets w on w.user_id = p.id
  where upper(p.customer_id) = v_target or upper(w.wallet_id) = v_target;
  if v_uid is null then
    raise exception 'not_found';
  end if;
  v_bal := public._coin_balance(v_uid);
  if p_coins > v_bal then
    raise exception 'insufficient_customer_coins' using detail = 'Customer has only ' || v_bal || ' coins';
  end if;
  insert into public.coin_ledger (txn_ref, user_id, kind, coins, note, created_by, idempotency_key)
  values (public._unique_code('SZCD-', 10, 'public.coin_ledger', 'txn_ref'), v_uid, 'reversal', p_coins, p_note, auth.uid(), p_idempotency_key)
  returning * into v_row;
  perform public._audit('coin_debited', 'coin_ledger', v_row.id::text, jsonb_build_object('user_id', v_uid, 'coins', p_coins, 'note', p_note));
  v_res := jsonb_build_object('id', v_row.id, 'txn_ref', v_row.txn_ref, 'coins', p_coins, 'new_balance', public._coin_balance(v_uid));
  perform public._idem_end('coin_debit', p_idempotency_key, v_res);
  return v_res;
end;
$$;
revoke all on function public.admin_coin_debit(text, bigint, text, text) from public, anon;
grant execute on function public.admin_coin_debit(text, bigint, text, text) to authenticated;

-- 3) Upgrade admin_set_festival to accept custom festival slugs + logo_url & apk_icon_url
create or replace function public.admin_set_festival(p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v jsonb := coalesce(p_value, '{}'::jsonb);
  v_theme text; v_int text; v_accent text; v_enabled boolean; v_start timestamptz; v_end timestamptz;
  v_offer jsonb; v_link text; v_code text; v_out jsonb; v_title text; v_greet text;
  v_oh text; v_ot text; v_oen boolean; v_ocode boolean; v_var int; v_tune boolean; v_turl text;
  v_logo text; v_apk_icon text;
begin
  perform public._require_admin();
  perform public.require_fresh(15);
  if jsonb_typeof(v) <> 'object' then raise exception 'invalid_input'; end if;
  v_theme := lower(btrim(coalesce(v ->> 'theme', 'none')));
  if v_theme !~ '^[a-z0-9][a-z0-9-]{0,39}$' then
    raise exception 'invalid_input' using detail = 'invalid festival theme slug';
  end if;
  v_int := lower(btrim(coalesce(v ->> 'intensity', 'medium')));
  if v_int not in ('low', 'medium', 'high') then v_int := 'medium'; end if;
  v_accent := btrim(coalesce(v ->> 'accent', '#f59e0b'));
  if v_accent !~ '^#[0-9A-Fa-f]{6}$' then v_accent := '#f59e0b'; end if;
  v_enabled := coalesce((v ->> 'enabled')::boolean, false);
  v_var := greatest(0, least(9, coalesce((v ->> 'variant')::int, 0)));
  v_tune := coalesce((v ->> 'tune')::boolean, true);
  v_turl := btrim(coalesce(v ->> 'tune_url', ''));
  if v_turl <> '' and v_turl !~ '^https://' then raise exception 'invalid_input' using detail = 'tune_url must be https://'; end if;
  v_logo := btrim(coalesce(v ->> 'logo_url', ''));
  if v_logo <> '' and v_logo !~ '^(https://|assets/)' then raise exception 'invalid_input' using detail = 'logo_url must be https://'; end if;
  v_apk_icon := btrim(coalesce(v ->> 'apk_icon_url', ''));
  if v_apk_icon <> '' and v_apk_icon !~ '^(https://|assets/)' then raise exception 'invalid_input' using detail = 'apk_icon_url must be https://'; end if;
  v_start := nullif(btrim(coalesce(v ->> 'starts_at', '')), '')::timestamptz;
  v_end := nullif(btrim(coalesce(v ->> 'ends_at', '')), '')::timestamptz;
  if v_enabled and v_start is not null and v_end is not null and v_end <= v_start then
    raise exception 'invalid_input' using detail = 'ends_at must be after starts_at';
  end if;
  v_title := public._festival_text(v, 'title', 60);
  v_greet := public._festival_text(v, 'greeting', 160);
  v_offer := coalesce(v -> 'offer', '{}'::jsonb);
  v_oen := coalesce((v_offer ->> 'enabled')::boolean, false);
  v_ocode := coalesce((v_offer ->> 'show_code')::boolean, false);
  v_link := btrim(coalesce(v_offer ->> 'link', ''));
  if v_link <> '' and v_link !~ '^(https://|[a-z0-9._/?=&%-]+)$' then
    raise exception 'invalid_input' using detail = 'invalid offer link';
  end if;
  v_code := btrim(coalesce(v_offer ->> 'code', ''));
  if v_code !~ '^[A-Za-z0-9_-]{0,30}$' then raise exception 'invalid_input' using detail = 'offer code: letters, numbers, - or _ (max 30)'; end if;
  v_oh := public._festival_text(v_offer, 'headline', 60);
  v_ot := public._festival_text(v_offer, 'text', 160);
  v_out := jsonb_build_object(
    'enabled', v_enabled,
    'theme', v_theme,
    'variant', v_var,
    'title', v_title,
    'greeting', v_greet,
    'intensity', v_int,
    'accent', v_accent,
    'tune', v_tune,
    'tune_url', nullif(v_turl, ''),
    'logo_url', nullif(v_logo, ''),
    'apk_icon_url', nullif(v_apk_icon, ''),
    'starts_at', v_start,
    'ends_at', v_end,
    'offer', jsonb_build_object('enabled', v_oen, 'headline', v_oh, 'text', v_ot, 'link', v_link, 'code', v_code, 'show_code', v_ocode),
    'version', floor(extract(epoch from now()))::bigint
  );
  perform set_config('sz.notice_seen', '1', true);
  insert into public.site_settings (key, value, is_public, updated_by)
  values ('festival', v_out, true, auth.uid())
  on conflict (key) do update set value = excluded.value, is_public = true, updated_by = excluded.updated_by;
  perform public._audit('festival_updated', 'site_settings', 'festival',
    jsonb_build_object('enabled', v_enabled, 'theme', v_theme, 'variant', v_var, 'logo_url', nullif(v_logo, ''), 'apk_icon_url', nullif(v_apk_icon, '')));
  return v_out;
end;
$$;
revoke all on function public.admin_set_festival(jsonb) from public, anon;
grant execute on function public.admin_set_festival(jsonb) to authenticated;

-- 4) Seed default public settings rows for Design Customizer, Footer Creators (OFF by default), and Custom Festivals
select set_config('sz.notice_seen', '1', true);
insert into public.site_settings (key, value, is_public) values
  ('design_theme', '{"enabled": false}'::jsonb, true),
  ('footer_creators', '{"enabled": false, "title": "Our Creators", "items": []}'::jsonb, true),
  ('custom_festivals', '[]'::jsonb, true)
on conflict (key) do nothing;
notify pgrst, 'reload schema';
