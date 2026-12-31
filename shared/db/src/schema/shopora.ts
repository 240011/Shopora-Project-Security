import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const usersTable = pgTable(
  "shopora_users",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
     role: text("role").notNull().default("customer"),
     phone: text("phone"),
     sessionVersion: integer("session_version").notNull().default(0),
     createdAt: createdAt(),
   },
   (table) => [uniqueIndex("shopora_users_email_unique").on(table.email)],
 );

export const categoriesTable = pgTable(
  "shopora_categories",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    imageUrl: text("image_url").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("shopora_categories_slug_unique").on(table.slug)],
);

export const productsTable = pgTable(
  "shopora_products",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    brand: text("brand").notNull(),
    description: text("description").notNull(),
    price: numeric("price", { precision: 12, scale: 2, mode: "number" }).notNull(),
    compareAtPrice: numeric("compare_at_price", {
      precision: 12,
      scale: 2,
      mode: "number",
    }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categoriesTable.id, { onDelete: "restrict" }),
    imageUrl: text("image_url").notNull(),
    images: text("images").array().notNull().default([]),
    sizes: text("sizes").array().notNull().default([]),
    colors: text("colors").array().notNull().default([]),
    stock: integer("stock").notNull().default(0),
    featured: boolean("featured").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("shopora_products_slug_unique").on(table.slug),
    index("shopora_products_category_idx").on(table.categoryId),
    index("shopora_products_active_featured_idx").on(table.active, table.featured),
  ],
);

export const cartItemsTable = pgTable(
  "shopora_cart_items",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => productsTable.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull().default(1),
    size: text("size").notNull().default(""),
    color: text("color").notNull().default(""),
    createdAt: createdAt(),
  },
  (table) => [
    unique("shopora_cart_item_variant_unique").on(
      table.userId,
      table.productId,
      table.size,
      table.color,
    ),
    index("shopora_cart_user_idx").on(table.userId),
  ],
);

export const wishlistTable = pgTable(
  "shopora_wishlist",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => productsTable.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    unique("shopora_wishlist_entry_unique").on(table.userId, table.productId),
    index("shopora_wishlist_user_idx").on(table.userId),
  ],
);

export const addressesTable = pgTable(
  "shopora_addresses",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    label: text("label").notNull().default("Home"),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    phone: text("phone").notNull(),
    line1: text("line_1").notNull(),
    line2: text("line_2"),
    city: text("city").notNull(),
    region: text("region").notNull(),
    postalCode: text("postal_code").notNull(),
    country: text("country").notNull().default("Nepal"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [index("shopora_addresses_user_idx").on(table.userId)],
);

export const couponsTable = pgTable(
  "shopora_coupons",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    type: text("type").notNull(),
    value: numeric("value", { precision: 12, scale: 2, mode: "number" }).notNull(),
    minOrder: numeric("min_order", {
      precision: 12,
      scale: 2,
      mode: "number",
    })
      .notNull()
      .default(0),
    active: boolean("active").notNull().default(true),
    usageLimit: integer("usage_limit"),
    usedCount: integer("used_count").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("shopora_coupons_code_unique").on(table.code)],
);

export const ordersTable = pgTable(
  "shopora_orders",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("placed"),
    paymentMethod: text("payment_method").notNull().default("cash_on_delivery"),
    paymentStatus: text("payment_status").notNull().default("pending"),
    subtotal: numeric("subtotal", {
      precision: 12,
      scale: 2,
      mode: "number",
    }).notNull(),
    shipping: numeric("shipping", {
      precision: 12,
      scale: 2,
      mode: "number",
    }).notNull(),
    discount: numeric("discount", {
      precision: 12,
      scale: 2,
      mode: "number",
    })
      .notNull()
      .default(0),
    total: numeric("total", { precision: 12, scale: 2, mode: "number" }).notNull(),
    couponCode: text("coupon_code"),
    idempotencyKey: text("idempotency_key").notNull(),
    addressLabel: text("address_label").notNull(),
    addressFirstName: text("address_first_name").notNull(),
    addressLastName: text("address_last_name").notNull(),
    addressPhone: text("address_phone").notNull(),
    addressLine1: text("address_line_1").notNull(),
    addressLine2: text("address_line_2"),
    addressCity: text("address_city").notNull(),
    addressRegion: text("address_region").notNull(),
    addressPostalCode: text("address_postal_code").notNull(),
    addressCountry: text("address_country").notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("shopora_orders_code_unique").on(table.code),
    uniqueIndex("shopora_orders_idempotency_unique").on(
      table.userId,
      table.idempotencyKey,
    ),
    index("shopora_orders_created_at_idx").on(table.createdAt),
    index("shopora_orders_user_idx").on(table.userId),
  ],
);

export const orderItemsTable = pgTable(
  "shopora_order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => ordersTable.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => productsTable.id, { onDelete: "restrict" }),
    productName: text("product_name").notNull(),
    imageUrl: text("image_url").notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: numeric("unit_price", {
      precision: 12,
      scale: 2,
      mode: "number",
    }).notNull(),
    size: text("size"),
    color: text("color"),
  },
  (table) => [index("shopora_order_items_order_idx").on(table.orderId)],
);

export const couponRedemptionsTable = pgTable(
  "shopora_coupon_redemptions",
  {
    id: serial("id").primaryKey(),
    couponId: integer("coupon_id")
      .notNull()
      .references(() => couponsTable.id, { onDelete: "restrict" }),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    orderId: integer("order_id")
      .notNull()
      .references(() => ordersTable.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    unique("shopora_coupon_user_once").on(table.couponId, table.userId),
    index("shopora_coupon_redemptions_user_idx").on(table.userId),
  ],
);

export const reviewsTable = pgTable(
  "shopora_reviews",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => productsTable.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: text("status").notNull().default("pending"),
    createdAt: createdAt(),
  },
  (table) => [
    unique("shopora_review_user_product_unique").on(table.productId, table.userId),
    index("shopora_reviews_product_status_idx").on(table.productId, table.status),
  ],
);

export const inventoryLogsTable = pgTable(
  "shopora_inventory_logs",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => productsTable.id, { onDelete: "restrict" }),
    userId: integer("user_id").references(() => usersTable.id, {
      onDelete: "set null",
    }),
    delta: integer("delta").notNull(),
    reason: text("reason").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (table) => [index("shopora_inventory_logs_product_idx").on(table.productId)],
);

export const mfaFactorsTable = pgTable(
  "shopora_mfa_factors",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("totp"),
     encryptedSecret: text("encrypted_secret").notNull(),
     recoveryCodes: text("recovery_codes").array().notNull().default([]),
     lastTotpTimeStep: integer("last_totp_time_step"),
     enabled: boolean("enabled").notNull().default(false),
     createdAt: createdAt(),
   },
  (table) => [
     uniqueIndex("shopora_mfa_factors_user_unique").on(table.userId),
     index("shopora_mfa_factors_user_idx").on(table.userId),
   ],
 );

export const passwordResetTokensTable = pgTable(
  "shopora_password_reset_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("shopora_password_reset_token_hash_unique").on(table.tokenHash),
    index("shopora_password_reset_user_idx").on(table.userId),
  ],
);

export const refreshTokensTable = pgTable(
  "shopora_refresh_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    replacedById: integer("replaced_by_id"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("shopora_refresh_token_hash_unique").on(table.tokenHash),
    index("shopora_refresh_tokens_user_idx").on(table.userId),
  ],
);
