# Incremental rollout status

This rollout is being implemented in small, reviewable steps on `copilot/smart-product-search`. Changes are not deployed to `shopzent.shop` from this branch.

## Completed code steps so far
- Search/ranking helpers and storefront hooks for typo tolerant search and available product rotation.
- Client-side photo matching for camera/gallery input; images remain on-device.
- Category tiles prefer configured category images and retain existing fallback content.
- Additive migration foundation for minimum quantity, provider metadata, and isolated demo fixture tables.
- Admin quick product search and visibility/availability actions have been added to the existing Products page.

## Not yet complete or live
- Product-level MOQ form, cart and checkout end-to-end validation and migration tests.
- Secure provider-specific gateway integrations, server secrets, webhook verification, payment reconciliation and refunds.
- Real PDF invoices and downloadable customer order history.
- Custom campaign notification manager/push delivery.
- Full demo order/user/review management UI and seeded status coverage.
- Location analytics verification, performance/load testing, image backup automation, security regression suite.
- Migration application and production deployment.

Do not treat metadata settings or visual search similarity as a payment gateway/AI object recognition integration. Do not mark an order paid unless the provider's signed server-side verification has succeeded.
