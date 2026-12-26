# Shopora

Shopora is a Nepal-focused online marketplace with a product storefront, customer accounts, cash-on-delivery checkout, and store administration.

## Run & Operate

- `pnpm run dev` — run the API and storefront together; the API reads local settings from the root `.env`
- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5001 by default)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL`, `SESSION_SECRET`
- Optional env: `CORS_ORIGINS` — comma-separated allowed browser origins (defaults to localhost:5173)
- Optional env: `SHOPORA_ADMIN_EMAIL` — matching registrations receive the initial admin role

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- Storefront UI: `frontend/src/`
- Mockup sandbox: `frontend/mockup-sandbox/`
- Shopora API routes: `backend/src/modules/`
- API contract: `shared/api-spec/openapi.yaml`
- Shopora PostgreSQL schema: `shared/db/src/schema/shopora.ts`
- Generated product images: `backend/assets/generated_images/`

## Architecture decisions

- PostgreSQL is the source of truth for catalog, customers, cart, orders, stock, reviews, and coupons.
- Checkout is cash on delivery only; online payment methods are not presented or simulated.
- The first admin account is selected through `SHOPORA_ADMIN_EMAIL` at registration; there is no public role-promotion endpoint.
- Product images are managed by URL. A file-upload service and password-reset email flow are not configured.
- Store amounts are displayed in NPR. Shipping is NPR 150 below NPR 3,000 and free at or above that threshold.

## Product

Shoppers can browse/search/filter products, register and sign in, manage their cart and wishlist, save delivery addresses, apply coupons, place COD orders, track order status, and submit reviews for moderation. Admins can manage products, categories, orders, customers, reviews, coupons, and export sales reports as CSV.

## User preferences

- The user selected PostgreSQL with cash on delivery and chose to continue without the proposed Shopify integration.

## Gotchas

- Set `SHOPORA_ADMIN_EMAIL` before creating the intended first admin account.
- The current preview and development database have starter catalog rows; production needs its own catalog seed before publishing.
- Reported order value is not collected payment revenue; COD payments remain pending until handled outside this app.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
