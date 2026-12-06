-- 0057: Per-game weekly Top-3 coin winners (30 / 20 / 10 coins) + self photo upload
-- for Memory Match (memory), Neon Snake (snake), and Whack-a-Mole (whack).
-- Uses the exact same coin_ledger treasury and coin rules as Tap Rush.

create table if not exists public.arcade_winners (
  id bigint generated always as identity primary key,
  game_id text not null check (game_id in ('memory', 'snake', 'whack')),
  week_key date not null,
  place int not null check (place between 1 and 3),
  user_id uuid not null references public.profiles(id) on delete cascade,
  score int not null check (score > 0),
  coins bigint not null check (coins >= 0),
  won_at timestamptz not null default now(),
  coin_ledger_id bigint references public.coin_ledger(id),
  display_name text,
  photo_url text,
  unique (game_id, week_key, place),
  unique (game_id, week_key, user_id)
);
alter table public.arcade_winners enable row level security;
drop policy if exists arcade_winners_public_read on public.arcade_winners;
create policy arcade_winners_public_read on public.arcade_winners for select to anon, authenticated using (true);

create or replace function public._arcade_week_ist()
returns date
language sql
stable
as $$
  select date_trunc('week', (now() at time zone 'Asia/Kolkata'))::date;
$$;

create or replace function public.arcade_game_state(p_game_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_wk date := public._arcade_week_ist();
  v_target int;
  v_winners jsonb;
  v_me jsonb := null;
  v_uid uuid := auth.uid();
begin
  if p_game_id not in ('memory', 'snake', 'whack') then
    raise exception 'invalid_game';
  end if;
  v_target := case p_game_id when 'memory' then 600 when 'snake' then 12 else 22 end;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', w.id,
    'place', w.place,
    'score', w.score,
    'coins', w.coins,
    'name', coalesce(nullif(btrim(w.display_name), ''), nullif(btrim(p.full_name), ''), 'Winner #' || w.place),
    'photo_url', w.photo_url,
    'won_at', w.won_at
  ) order by w.place), '[]'::jsonb)
  into v_winners
  from public.arcade_winners w
  left join public.profiles p on p.id = w.user_id
  where w.game_id = p_game_id and w.week_key = v_wk;

  if v_uid is not null then
    select jsonb_build_object(
      'id', w.id, 'place', w.place, 'coins', w.coins, 'score', w.score,
      'display_name', w.display_name, 'photo_url', w.photo_url
    )
    into v_me
    from public.arcade_winners w
    where w.game_id = p_game_id and w.week_key = v_wk and w.user_id = v_uid
    limit 1;
  end if;

  return jsonb_build_object(
    'game_id', p_game_id,
    'week_key', v_wk,
    'target', v_target,
    'prizes', jsonb_build_array(30, 20, 10),
    'spots_left', greatest(0, 3 - jsonb_array_length(v_winners)),
    'winners', v_winners,
    'my_win', v_me
  );
end;
$$;
revoke all on function public.arcade_game_state(text) from public;
grant execute on function public.arcade_game_state(text) to anon, authenticated;

create or replace function public.arcade_game_claim(p_game_id text, p_score int, p_duration_ms int default 15000)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_wk date := public._arcade_week_ist();
  v_target int;
  v_max_score int;
  v_min_ms int;
  v_cnt int;
  v_place int;
  v_coins bigint;
  v_led_id bigint;
  v_wid bigint;
  v_s public.coin_settings;
begin
  if v_uid is null then raise exception 'login_required'; end if;
  if p_game_id not in ('memory', 'snake', 'whack') then raise exception 'invalid_game'; end if;
  v_target := case p_game_id when 'memory' then 600 when 'snake' then 12 else 22 end;
  v_max_score := case p_game_id when 'memory' then 1000 when 'snake' then 300 else 120 end;
  v_min_ms := case p_game_id when 'memory' then 4000 when 'snake' then 5000 else 20000 end;

  if p_score is null or p_score < v_target then
    return jsonb_build_object('won', false, 'reason', 'below_target', 'target', v_target);
  end if;
  if p_score > v_max_score or coalesce(p_duration_ms, 0) < v_min_ms then
    return jsonb_build_object('won', false, 'reason', 'invalid_run');
  end if;

  -- Serialize per game+week via coin_settings row lock
  select * into v_s from public.coin_settings where id = 1 for update;
  if not coalesce(v_s.enabled, false) then
    return jsonb_build_object('won', false, 'reason', 'coins_disabled');
  end if;

  if exists (select 1 from public.arcade_winners where game_id = p_game_id and week_key = v_wk and user_id = v_uid) then
    return jsonb_build_object('won', false, 'reason', 'already_won_this_week');
  end if;

  select count(*) into v_cnt from public.arcade_winners where game_id = p_game_id and week_key = v_wk;
  if v_cnt >= 3 then
    return jsonb_build_object('won', false, 'reason', 'winners_decided');
  end if;

  v_place := v_cnt + 1;
  v_coins := case v_place when 1 then 30 when 2 then 20 else 10 end;

  if v_coins > public._coin_treasury_available() then
    return jsonb_build_object('won', false, 'reason', 'insufficient_treasury');
  end if;

  insert into public.coin_ledger (txn_ref, user_id, kind, coins, note, idempotency_key)
  values (
    public._unique_code('SZGW-', 10, 'public.coin_ledger', 'txn_ref'),
    v_uid, 'issue', v_coins,
    'Weekly game prize (' || p_game_id || ' #' || v_place || ', week ' || v_wk::text || ')',
    'arcade-' || p_game_id || '-' || v_wk::text || '-' || v_place::text
  ) returning id into v_led_id;

  insert into public.arcade_winners (game_id, week_key, place, user_id, score, coins, coin_ledger_id)
  values (p_game_id, v_wk, v_place, v_uid, p_score, v_coins, v_led_id)
  returning id into v_wid;

  return jsonb_build_object('won', true, 'winner_id', v_wid, 'place', v_place, 'coins', v_coins, 'score', p_score);
end;
$$;
revoke all on function public.arcade_game_claim(text, int, int) from public, anon;
grant execute on function public.arcade_game_claim(text, int, int) to authenticated;

create or replace function public.arcade_submit_winner(p_winner_id bigint, p_name text, p_photo_url text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_photo text := nullif(btrim(coalesce(p_photo_url, '')), '');
  v_row public.arcade_winners;
begin
  if v_uid is null then raise exception 'login_required'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 30 then
    raise exception 'invalid_name';
  end if;
  if v_photo is not null and v_photo !~ '^https://' then
    raise exception 'invalid_photo_url';
  end if;
  update public.arcade_winners
  set display_name = v_name, photo_url = coalesce(v_photo, photo_url)
  where id = p_winner_id and user_id = v_uid
  returning * into v_row;
  if not found then raise exception 'not_found'; end if;
  return jsonb_build_object('ok', true, 'id', v_row.id, 'display_name', v_row.display_name, 'photo_url', v_row.photo_url);
end;
$$;
revoke all on function public.arcade_submit_winner(bigint, text, text) from public, anon;
grant execute on function public.arcade_submit_winner(bigint, text, text) to authenticated;

notify pgrst, 'reload schema';
