-- 0053: add indexes to foreign keys flagged by the performance advisor.
do $$
declare r record; cols text; idx_name text;
begin
  for r in
    select conname, conrelid, conkey
    from pg_constraint
    where contype = 'f' and connamespace = 'public'::regnamespace
      and conname = any (array['affiliate_clicks_product_id_fkey','coin_transfer_requests_receiver_id_fkey','coin_transfer_requests_receiver_ledger_id_fkey','coin_transfer_requests_sender_ledger_id_fkey','coupon_redemptions_order_id_fkey','customer_dues_order_id_fkey','customer_dues_user_id_fkey','demo_orders_demo_customer_id_fkey','demo_reviews_demo_customer_id_fkey','game_winners_run_id_fkey','game_winners_user_id_fkey','order_items_product_id_fkey','orders_referrer_id_fkey','payment_status_history_submission_id_fkey','product_coupons_coupon_id_fkey','product_reviews_order_id_fkey','recently_viewed_product_id_fkey','referral_rewards_buyer_id_fkey','referral_rewards_issue_ledger_id_fkey','referral_rewards_product_id_fkey','referral_rewards_reversal_ledger_id_fkey','refund_events_refund_id_fkey','refund_ledger_return_id_fkey','refund_ledger_user_id_fkey','returns_user_id_fkey','wallet_ledger_return_id_fkey','wallet_ledger_reverses_id_fkey','wallet_ledger_wallet_id_fkey','wishlist_product_id_fkey']::text[])
  loop
    select string_agg(format('%I', a.attname), ', ' order by u.ord)
      into cols
      from unnest(r.conkey) with ordinality u(attnum, ord)
      join pg_attribute a on a.attrelid = r.conrelid and a.attnum = u.attnum;
    idx_name := left(r.conname || '_idx', 63);
    execute format('create index if not exists %I on %s (%s)', idx_name, r.conrelid::regclass, cols);
  end loop;
end $$;
