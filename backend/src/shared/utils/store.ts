import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  sql,
} from "drizzle-orm";
import {
  addressesTable,
  cartItemsTable,
  categoriesTable,
  couponsTable,
  db,
  orderItemsTable,
  ordersTable,
  productsTable,
  reviewsTable,
} from "@workspace/db";

export const productFields = {
  id: productsTable.id,
  name: productsTable.name,
  slug: productsTable.slug,
  brand: productsTable.brand,
  description: productsTable.description,
  price: productsTable.price,
  compareAtPrice: productsTable.compareAtPrice,
  categoryId: productsTable.categoryId,
  categoryName: categoriesTable.name,
  imageUrl: productsTable.imageUrl,
  images: productsTable.images,
  sizes: productsTable.sizes,
  colors: productsTable.colors,
  stock: productsTable.stock,
  featured: productsTable.featured,
  active: productsTable.active,
  createdAt: productsTable.createdAt,
};

export type ProductRow = {
  id: number;
  name: string;
  slug: string;
  brand: string;
  description: string;
  price: number;
  compareAtPrice: number | null;
  categoryId: number;
  categoryName: string;
  imageUrl: string;
  images: string[];
  sizes: string[];
  colors: string[];
  stock: number;
  featured: boolean;
  active: boolean;
  createdAt: Date;
};

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function toProducts(rows: ProductRow[]) {
  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const stats = await db
    .select({
      productId: reviewsTable.productId,
      rating: sql<number>`coalesce(avg(${reviewsTable.rating}), 0)`,
      reviewCount: count(reviewsTable.id),
    })
    .from(reviewsTable)
    .where(
      and(
        inArray(reviewsTable.productId, ids),
        eq(reviewsTable.status, "approved"),
      ),
    )
    .groupBy(reviewsTable.productId);
  const byProductId = new Map(stats.map((row) => [row.productId, row]));

  return rows.map((row) => {
    const statsRow = byProductId.get(row.id);
    return {
      ...row,
      rating: statsRow ? roundMoney(Number(statsRow.rating)) : 0,
      reviewCount: statsRow?.reviewCount ?? 0,
    };
  });
}

export async function getProductById(id: number, activeOnly = true) {
  const [row] = await db
    .select(productFields)
    .from(productsTable)
    .innerJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(
      and(
        eq(productsTable.id, id),
        activeOnly ? eq(productsTable.active, true) : undefined,
      ),
    )
    .limit(1);
  if (!row) return undefined;
  return (await toProducts([row as ProductRow]))[0];
}

export async function getProductPage(options: {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  sort?: string;
  page?: number;
  pageSize?: number;
  activeOnly?: boolean;
}) {
  const page = Math.max(options.page ?? 1, 1);
  const pageSize = Math.min(Math.max(options.pageSize ?? 12, 1), 48);
  const conditions = [
    options.activeOnly === false ? undefined : eq(productsTable.active, true),
    options.q
      ? or(
          ilike(productsTable.name, `%${options.q}%`),
          ilike(productsTable.brand, `%${options.q}%`),
          ilike(productsTable.description, `%${options.q}%`),
        )
      : undefined,
    options.category ? eq(categoriesTable.slug, options.category) : undefined,
    options.brand ? ilike(productsTable.brand, `%${options.brand}%`) : undefined,
    options.minPrice !== undefined
      ? gte(productsTable.price, options.minPrice)
      : undefined,
    options.maxPrice !== undefined
      ? lte(productsTable.price, options.maxPrice)
      : undefined,
    options.minRating !== undefined
      ? sql`coalesce((select avg(rating) from shopora_reviews where product_id = ${productsTable.id} and status = 'approved'), 0) >= ${options.minRating}`
      : undefined,
  ];
  const where = and(...conditions);
  const order = (() => {
    switch (options.sort) {
      case "price-asc":
        return [asc(productsTable.price)];
      case "price-desc":
        return [desc(productsTable.price)];
      case "popular":
        return [
          desc(sql<number>`coalesce((select sum(${orderItemsTable.quantity}) from ${orderItemsTable} inner join ${ordersTable} on ${orderItemsTable.orderId} = ${ordersTable.id} where ${orderItemsTable.productId} = ${productsTable.id} and ${ordersTable.status} = 'delivered'), 0)`),
          desc(productsTable.featured),
          desc(productsTable.createdAt),
        ];
      case "newest":
        return [desc(productsTable.createdAt)];
      default:
        return [desc(productsTable.featured), desc(productsTable.createdAt)];
    }
  })();
  const [countRow] = await db
    .select({ total: count(productsTable.id) })
    .from(productsTable)
    .innerJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(where);
  const rows = await db
    .select(productFields)
    .from(productsTable)
    .innerJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(where)
    .orderBy(...order)
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const total = countRow?.total ?? 0;
  const items = await toProducts(rows as ProductRow[]);

  return {
    items,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getCategories(activeOnly = true) {
  const rows = await db
    .select({
      id: categoriesTable.id,
      name: categoriesTable.name,
      slug: categoriesTable.slug,
      imageUrl: categoriesTable.imageUrl,
      active: categoriesTable.active,
      productCount: count(productsTable.id),
    })
    .from(categoriesTable)
    .leftJoin(
      productsTable,
      and(
        eq(productsTable.categoryId, categoriesTable.id),
        eq(productsTable.active, true),
      ),
    )
    .where(activeOnly ? eq(categoriesTable.active, true) : undefined)
    .groupBy(categoriesTable.id)
    .orderBy(asc(categoriesTable.name));
  return rows.map((row) => ({ ...row, productCount: Number(row.productCount) }));
}

export async function getCartForUser(userId: number) {
  const rows = await db
    .select({
      item: cartItemsTable,
      ...productFields,
    })
    .from(cartItemsTable)
    .innerJoin(productsTable, eq(cartItemsTable.productId, productsTable.id))
    .innerJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
    .where(eq(cartItemsTable.userId, userId))
    .orderBy(desc(cartItemsTable.createdAt));
  const productViews = await toProducts(rows as ProductRow[]);
  const viewById = new Map(productViews.map((product) => [product.id, product]));
  const items = rows.map(({ item, id }) => {
    const product = viewById.get(id)!;
    return {
      id: item.id,
      product,
      quantity: item.quantity,
      size: item.size || null,
      color: item.color || null,
      lineTotal: roundMoney(product.price * item.quantity),
    };
  });
  return {
    items,
    subtotal: roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0)),
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
  };
}

export async function getOrderById(orderId: number) {
  const [order] = await db
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.id, orderId))
    .limit(1);
  if (!order) return undefined;
  const lines = await db
    .select()
    .from(orderItemsTable)
    .where(eq(orderItemsTable.orderId, order.id))
    .orderBy(asc(orderItemsTable.id));
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    subtotal: order.subtotal,
    shipping: order.shipping,
    discount: order.discount,
    total: order.total,
    address: {
      id: 0,
      label: order.addressLabel,
      firstName: order.addressFirstName,
      lastName: order.addressLastName,
      phone: order.addressPhone,
      line1: order.addressLine1,
      line2: order.addressLine2,
      city: order.addressCity,
      region: order.addressRegion,
      postalCode: order.addressPostalCode,
      country: order.addressCountry,
      isDefault: false,
    },
    items: lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      imageUrl: line.imageUrl,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      size: line.size,
      color: line.color,
    })),
    createdAt: order.createdAt,
  };
}

export async function getCouponByCode(code: string) {
  const [coupon] = await db
    .select()
    .from(couponsTable)
    .where(eq(couponsTable.code, code.toUpperCase()))
    .limit(1);
  return coupon;
}

export function couponDiscount(
  coupon: typeof couponsTable.$inferSelect,
  subtotal: number,
): number {
  if (coupon.type === "percent") {
    return roundMoney((subtotal * Math.min(coupon.value, 100)) / 100);
  }
  return roundMoney(Math.min(coupon.value, subtotal));
}

export function couponIsUsable(
  coupon: typeof couponsTable.$inferSelect | undefined,
  subtotal: number,
): coupon is typeof couponsTable.$inferSelect {
  return Boolean(
    coupon &&
      coupon.active &&
      coupon.minOrder <= subtotal &&
      (!coupon.expiresAt || coupon.expiresAt.getTime() >= Date.now()) &&
      (coupon.usageLimit === null || coupon.usedCount < coupon.usageLimit),
  );
}

export async function getAddressForUser(userId: number, addressId: number) {
  const [address] = await db
    .select()
    .from(addressesTable)
    .where(
      and(eq(addressesTable.userId, userId), eq(addressesTable.id, addressId)),
    )
    .limit(1);
  return address;
}

export const shippingFor = (subtotal: number) =>
  subtotal >= 3000 ? 0 : 150;

