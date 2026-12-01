# Shopzent improvements — rollout notes

This update is additive and is delivered in small steps to protect the running storefront. The existing UPI payment flow remains the active payment route until a real gateway integration is configured and verified.

## Migration 0045
Apply the SQL migration after 0044. It adds per-product minimum-order fields with a database guard, a non-secret admin-only gateway metadata registry, and separate RLS-protected demo fixture tables. It seeds exactly 160 demo identities using `example.test` emails and reserved `000000xxxx` phone values. Demo records do not enter customer/order/review or revenue tables.

**Credentials:** Do not store provider API secrets in `site_settings`, frontend code, or any table readable by browser clients. Put secrets in Supabase Edge Function secrets and implement each provider's signed webhook verification before marking an order paid. This commit does not claim that Razorpay/Cashfree are live.

## Search and photo search
Search spelling aliases and Hindi/English matching are handled locally against published product data. Camera/gallery image comparison is client-side and heuristic (color/layout similarity), not machine-vision object recognition. Photos are not uploaded. For large catalogs, a server-side search index or licensed vision model will be needed.

## Rollout
1. Review and apply `supabase/migrations/0045_shopzent_improvements.sql` in the same project that already has migrations 0001–0044.
2. Test in staging first, then deploy the static site through the existing GitHub Pages workflow.
3. Keep the current UPI/UTR workflow enabled until provider credentials, webhook signing, payment reconciliation and refund paths have been implemented and tested with the provider's sandbox.
