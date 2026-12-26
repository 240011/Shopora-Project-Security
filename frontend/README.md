# Shopora

Shopora is a Nepal-focused marketplace starter built with a React storefront, an Express API, and PostgreSQL. It supports customer accounts and a cash-on-delivery order flow.

## Run locally

The project is a pnpm workspace:

```sh
pnpm --filter @workspace/shopora run dev
pnpm --filter @workspace/api-server run dev
```

The API, storefront, and database schema are registered as Replit artifacts/workflows in this workspace. To check TypeScript across the workspace:

```sh
pnpm run typecheck
```

## Environment

- `DATABASE_URL` — PostgreSQL connection used by the API.
- `SESSION_SECRET` — signing secret for the Shopora session cookie.
- `SHOPORA_ADMIN_EMAIL` — optional email address to receive the admin role when registering. Set this before creating that account.

The session cookie is HTTP-only and uses a seven-day expiry. Passwords are hashed before storage. Admin APIs require the admin role.

## What is included

- Product catalog with category, brand, price, rating, search, sorting, and pagination filters.
- Customer registration, sign-in, profile and password updates.
- Account-scoped cart, wishlist, and delivery addresses.
- Coupon validation and order checkout with inventory updates and idempotency protection.
- Cash-on-delivery orders, customer order history and tracking.
- Product reviews submitted for admin moderation.
- Admin product/category/order/customer/review/coupon management and CSV sales reporting.
- Six starter catalog products, four categories, and a `WELCOME10` coupon in the development database.

## Payments, shipping, and currency

Prices and reports are shown in Nepalese rupees (NPR). Delivery costs NPR 150 below a NPR 3,000 subtotal and is free at or above NPR 3,000. Checkout currently accepts cash on delivery only. It does not claim that an online payment has succeeded or mark COD orders as paid. eSewa, Khalti, and Stripe are not connected.

Admin reports display order value, not money collected. COD collection and reconciliation happen outside this starter app.

## Catalog and media

The sample catalog is starter data, not a production inventory feed. Replace it with your own products and inventory before launch. Admins can manage product images by URL; direct file upload and cloud object storage are not configured.

The provided starter product images are served from `backend/assets/generated_images/`. Keep those files present if using the seeded catalog.

## Account and email limitations

Customers can change their password after signing in. Password-reset email, transactional order email, and email verification are not configured because no email service is connected.

## Production readiness

Preview/development data is separate from production data. Before publishing, configure production environment values, seed the production database with the approved catalog, set `SHOPORA_ADMIN_EMAIL` before creating the admin account, and verify storefront content and inventory. Online payments, file uploads, email, and payment reconciliation require separate integrations.
