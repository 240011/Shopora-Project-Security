import { Router, type IRouter } from "express";
import z from "zod";
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  ne,
  or,
  sql,
} from "drizzle-orm";
import {
  CreateAdminCategoryBody,
  CreateAdminCategoryResponse,
  CreateAdminCouponBody,
  CreateAdminCouponResponse,
  CreateAdminProductBody,
  CreateAdminProductResponse,
  DeleteAdminCategoryParams,
  DeleteAdminCategoryResponse,
  DeleteAdminCouponParams,
  DeleteAdminCouponResponse,
  DeleteAdminProductParams,
  DeleteAdminProductResponse,
  GetAdminCategoriesResponse,
  GetAdminCouponsResponse,
  GetAdminCustomersQueryParams,
  GetAdminCustomersResponse,
  GetAdminOrdersQueryParams,
  GetAdminOrdersResponse,
  GetAdminProductsResponse,
  GetAdminReviewsQueryParams,
  GetAdminReviewsResponse,
  GetAdminSummaryResponse,
  GetSalesReportResponse,
  ModerateReviewBody,
  ModerateReviewParams,
  ModerateReviewResponse,
  UpdateAdminCategoryBody,
  UpdateAdminCategoryParams,
  UpdateAdminCategoryResponse,
  UpdateAdminCouponBody,
  UpdateAdminCouponParams,
  UpdateAdminCouponResponse,
  UpdateAdminProductBody,
  UpdateAdminProductParams,
  UpdateAdminProductResponse,
  UpdateOrderStatusBody,
  UpdateOrderStatusParams,
  UpdateOrderStatusResponse,
} from "@workspace/api-zod";
import {
  categoriesTable,
  couponRedemptionsTable,
  couponsTable,
  db,
  inventoryLogsTable,
  orderItemsTable,
  ordersTable,
  productsTable,
  reviewsTable,
  usersTable,
} from "@workspace/db";
import {
  requireAdmin,
  requireAuth,
} from "../../shared/utils/auth";
import {
  getCategories,
  getOrderById,
  getProductById,
  getProductPage,
} from "../../shared/utils/store";

const router: IRouter = Router();
router.use(requireAuth, requireAdmin);

function slugBase(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || `item-${Date.now()}`;
}

async function uniqueSlug(
  table: typeof productsTable | typeof categoriesTable,
  value: string,
  excludeId?: number,
): Promise<string> {
  const base = slugBase(value);
  let candidate = base;
  let suffix = 2;
  while (true) {
    const [match] = await db
      .select({ id: table.id })
      .from(table)
      .where(
        and(
          eq(table.slug, candidate),
          excludeId === undefined ? undefined : ne(table.id, excludeId),
        ),
      )
      .limit(1);
    if (!match) return candidate;
    candidate = `${base}-${suffix++}`;
  }
}

function couponView(row: typeof couponsTable.$inferSelect) {
  return {
    ...row,
    expiresAt: row.expiresAt,
  };
}

router.get("/admin/summary", async (_request, response): Promise<void> => {
  const [sales] = await db
    .select({
      revenue: sql<number>`coalesce(sum(case when ${ordersTable.status} <> 'cancelled' then ${ordersTable.total} else 0 end), 0)`,
      orders: sql<number>`count(*) filter (where ${ordersTable.status} <> 'cancelled')`,
    })
    .from(ordersTable);
  const [customers] = await db
    .select({ total: count(usersTable.id) })
    .from(usersTable)
    .where(eq(usersTable.role, "customer"));
  const [productCounts] = await db
    .select({
      total: count(productsTable.id),
      lowStock: sql<number>`count(*) filter (where ${productsTable.stock} <= 5)`,
    })
    .from(productsTable)
    .where(eq(productsTable.active, true));

  const firstDay = new Date();
  firstDay.setUTCDate(1);
  firstDay.setUTCHours(0, 0, 0, 0);
  firstDay.setUTCMonth(firstDay.getUTCMonth() - 5);
  const monthlyRows = await db
    .select({
      month: sql<string>`to_char(${ordersTable.createdAt}, 'YYYY-MM')`,
      revenue: sql<number>`coalesce(sum(${ordersTable.total}), 0)`,
      orders: count(ordersTable.id),
    })
    .from(ordersTable)
    .where(
      and(
        gte(ordersTable.createdAt, firstDay),
        ne(ordersTable.status, "cancelled"),
      ),
    )
    .groupBy(sql`to_char(${ordersTable.createdAt}, 'YYYY-MM')`)
    .orderBy(sql`to_char(${ordersTable.createdAt}, 'YYYY-MM')`);
  const salesByMonth = new Map(
    monthlyRows.map((row) => [
      row.month,
      {
        month: row.month,
        revenue: Number(row.revenue),
        orders: Number(row.orders),
      },
    ]),
  );
  const monthlySales = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(firstDay);
    date.setUTCMonth(firstDay.getUTCMonth() + index);
    const month = date.toISOString().slice(0, 7);
    return salesByMonth.get(month) ?? { month, revenue: 0, orders: 0 };
  });
  const latest = await db
    .select({ id: ordersTable.id })
    .from(ordersTable)
    .orderBy(desc(ordersTable.createdAt))
    .limit(5);
  const recentOrders = await Promise.all(
    latest.map(({ id }) => getOrderById(id)),
  );
  response.json(
    GetAdminSummaryResponse.parse({
      revenue: Number(sales?.revenue ?? 0),
      orders: Number(sales?.orders ?? 0),
      customers: Number(customers?.total ?? 0),
      products: Number(productCounts?.total ?? 0),
      lowStock: Number(productCounts?.lowStock ?? 0),
      monthlySales,
      recentOrders: recentOrders.filter(Boolean),
    }),
  );
});

router.get("/admin/products", async (_request, response): Promise<void> => {
  const page = await getProductPage({
    activeOnly: false,
    page: 1,
    pageSize: 48,
    sort: "newest",
  });
  response.json(GetAdminProductsResponse.parse(page.items));
});

router.post(
  "/admin/products",
  async (request, response): Promise<void> => {
    const parsed = CreateAdminProductBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }
    const [category] = await db
      .select({ id: categoriesTable.id })
      .from(categoriesTable)
      .where(
        and(
          eq(categoriesTable.id, parsed.data.categoryId),
          eq(categoriesTable.active, true),
        ),
      )
      .limit(1);
    if (!category) {
      response.status(400).json({ error: "Choose an active category." });
      return;
    }
    const [product] = await db
      .insert(productsTable)
      .values({
        ...parsed.data,
        slug: await uniqueSlug(productsTable, parsed.data.name),
        images: parsed.data.images ?? [],
        sizes: parsed.data.sizes ?? [],
        colors: parsed.data.colors ?? [],
        featured: parsed.data.featured ?? false,
        active: parsed.data.active ?? true,
      })
      .returning();
    if (product.stock > 0) {
      await db.insert(inventoryLogsTable).values({
        productId: product.id,
        userId: request.shoporaUser!.id,
        delta: product.stock,
        reason: "product_created",
      });
    }
    const view = await getProductById(product.id, false);
    response
      .status(201)
      .json(CreateAdminProductResponse.parse(view));
  },
);

router.patch(
  "/admin/products/:id",
  async (request, response): Promise<void> => {
    const params = UpdateAdminProductParams.safeParse(request.params);
    const body = UpdateAdminProductBody.safeParse(request.body);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    if (!body.success) {
      response.status(400).json({ error: body.error.message });
      return;
    }
    const [old] = await db
      .select()
      .from(productsTable)
      .where(eq(productsTable.id, params.data.id))
      .limit(1);
    if (!old) {
      response.status(404).json({ error: "Product not found." });
      return;
    }
    if (body.data.categoryId !== undefined) {
      const [category] = await db
        .select({ id: categoriesTable.id })
        .from(categoriesTable)
        .where(
          and(
            eq(categoriesTable.id, body.data.categoryId),
            eq(categoriesTable.active, true),
          ),
        )
        .limit(1);
      if (!category) {
        response.status(400).json({ error: "Choose an active category." });
        return;
      }
    }
    const updateValues = {
      ...body.data,
      ...(body.data.name
        ? { slug: await uniqueSlug(productsTable, body.data.name, old.id) }
        : {}),
    };
    const [updated] = await db
      .update(productsTable)
      .set(updateValues)
      .where(eq(productsTable.id, old.id))
      .returning();
    if (body.data.stock !== undefined && body.data.stock !== old.stock) {
      await db.insert(inventoryLogsTable).values({
        productId: old.id,
        userId: request.shoporaUser!.id,
        delta: body.data.stock - old.stock,
        reason: "admin_stock_adjustment",
      });
    }
    const view = await getProductById(updated.id, false);
    response.json(UpdateAdminProductResponse.parse(view));
  },
);

router.delete(
  "/admin/products/:id",
  async (request, response): Promise<void> => {
    const params = DeleteAdminProductParams.safeParse(request.params);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    const [product] = await db
      .update(productsTable)
      .set({ active: false, featured: false })
      .where(eq(productsTable.id, params.data.id))
      .returning({ id: productsTable.id });
    if (!product) {
      response.status(404).json({ error: "Product not found." });
      return;
    }
    response.sendStatus(204);
  },
);

router.get("/admin/categories", async (_request, response): Promise<void> => {
  response.json(GetAdminCategoriesResponse.parse(await getCategories(false)));
});

router.post(
  "/admin/categories",
  async (request, response): Promise<void> => {
    const parsed = CreateAdminCategoryBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }
    const [category] = await db
      .insert(categoriesTable)
      .values({
        ...parsed.data,
        slug: await uniqueSlug(categoriesTable, parsed.data.name),
        active: parsed.data.active ?? true,
      })
      .returning();
    response.status(201).json(
      CreateAdminCategoryResponse.parse({
        ...category,
        productCount: 0,
      }),
    );
  },
);

router.patch(
  "/admin/categories/:id",
  async (request, response): Promise<void> => {
    const params = UpdateAdminCategoryParams.safeParse(request.params);
    const body = UpdateAdminCategoryBody.safeParse(request.body);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    if (!body.success) {
      response.status(400).json({ error: body.error.message });
      return;
    }
    const updateValues = {
      ...body.data,
      ...(body.data.name
        ? {
            slug: await uniqueSlug(
              categoriesTable,
              body.data.name,
              params.data.id,
            ),
          }
        : {}),
    };
    const [category] = await db
      .update(categoriesTable)
      .set(updateValues)
      .where(eq(categoriesTable.id, params.data.id))
      .returning();
    if (!category) {
      response.status(404).json({ error: "Category not found." });
      return;
    }
    const [counts] = await db
      .select({ productCount: count(productsTable.id) })
      .from(productsTable)
      .where(
        and(
          eq(productsTable.categoryId, category.id),
          eq(productsTable.active, true),
        ),
      );
    response.json(
      UpdateAdminCategoryResponse.parse({
        ...category,
        productCount: Number(counts?.productCount ?? 0),
      }),
    );
  },
);

router.delete(
  "/admin/categories/:id",
  async (request, response): Promise<void> => {
    const params = DeleteAdminCategoryParams.safeParse(request.params);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    const [inUse] = await db
      .select({ id: productsTable.id })
      .from(productsTable)
      .where(eq(productsTable.categoryId, params.data.id))
      .limit(1);
    if (inUse) {
      response.status(409).json({
        error: "Move or archive this category's products before deleting it.",
      });
      return;
    }
    const [deleted] = await db
      .delete(categoriesTable)
      .where(eq(categoriesTable.id, params.data.id))
      .returning({ id: categoriesTable.id });
    if (!deleted) {
      response.status(404).json({ error: "Category not found." });
      return;
    }
    response.sendStatus(204);
  },
);

router.get("/admin/orders", async (request, response): Promise<void> => {
  const query = GetAdminOrdersQueryParams.safeParse(request.query);
  if (!query.success) {
    response.status(400).json({ error: query.error.message });
    return;
  }
  const rows = await db
    .select({ id: ordersTable.id })
    .from(ordersTable)
    .where(query.data.status ? eq(ordersTable.status, query.data.status) : undefined)
    .orderBy(desc(ordersTable.createdAt))
    .limit(200);
  const orders = await Promise.all(rows.map(({ id }) => getOrderById(id)));
  response.json(GetAdminOrdersResponse.parse(orders.filter(Boolean)));
});

router.patch(
  "/admin/orders/:id/status",
  async (request, response): Promise<void> => {
    const params = UpdateOrderStatusParams.safeParse(request.params);
    const body = UpdateOrderStatusBody.safeParse(request.body);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    if (!body.success) {
      response.status(400).json({ error: body.error.message });
      return;
    }
    const result = await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(ordersTable)
        .where(eq(ordersTable.id, params.data.id))
        .limit(1);
      if (!order) return { kind: "missing" as const };
      if (order.status === "cancelled") {
        return { kind: "already_cancelled" as const };
      }
      const allowedTransitions: Record<string, string[]> = {
        placed: ["processing", "cancelled"],
        processing: ["shipped", "cancelled"],
        shipped: ["delivered"],
        delivered: [],
        cancelled: [],
      };
      if (!allowedTransitions[order.status]?.includes(body.data.status)) {
        return { kind: "invalid_transition" as const };
      }
      if (body.data.status === "cancelled") {
        const items = await tx
          .select()
          .from(orderItemsTable)
          .where(eq(orderItemsTable.orderId, order.id));
        for (const item of items) {
          await tx
            .update(productsTable)
            .set({ stock: sql`${productsTable.stock} + ${item.quantity}` })
            .where(eq(productsTable.id, item.productId));
          await tx.insert(inventoryLogsTable).values({
            productId: item.productId,
            userId: request.shoporaUser!.id,
            delta: item.quantity,
            reason: "order_cancelled",
            note: order.code,
          });
        }
      }
      const [updated] = await tx
        .update(ordersTable)
        .set({ status: body.data.status, updatedAt: new Date() })
        .where(eq(ordersTable.id, order.id))
        .returning({ id: ordersTable.id });
      return { kind: "updated" as const, id: updated.id };
    });
    if (result.kind === "missing") {
      response.status(404).json({ error: "Order not found." });
      return;
    }
    if (result.kind === "invalid_transition") {
      response.status(409).json({
        error: "That order status change is not allowed.",
      });
      return;
    }
    if (result.kind === "already_cancelled") {
      response.status(409).json({ error: "This order is already cancelled." });
      return;
    }
    const order = await getOrderById(result.id);
    response.json(UpdateOrderStatusResponse.parse(order));
  },
);

router.get(
  "/admin/customers",
  async (request, response): Promise<void> => {
    const query = GetAdminCustomersQueryParams.safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: query.error.message });
      return;
    }
    const rows = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        phone: usersTable.phone,
        createdAt: usersTable.createdAt,
        orderCount: sql<number>`count(${ordersTable.id}) filter (where ${ordersTable.status} <> 'cancelled')`,
        totalSpent: sql<number>`coalesce(sum(case when ${ordersTable.status} <> 'cancelled' then ${ordersTable.total} else 0 end), 0)`,
      })
      .from(usersTable)
      .leftJoin(ordersTable, eq(usersTable.id, ordersTable.userId))
      .where(
        and(
          eq(usersTable.role, "customer"),
          query.data.q
            ? or(
                ilike(usersTable.name, `%${query.data.q}%`),
                ilike(usersTable.email, `%${query.data.q}%`),
              )
            : undefined,
        ),
      )
      .groupBy(usersTable.id)
      .orderBy(desc(usersTable.createdAt))
      .limit(200);
    response.json(
      GetAdminCustomersResponse.parse(
        rows.map((row) => ({
          ...row,
          orderCount: Number(row.orderCount),
          totalSpent: Number(row.totalSpent),
        })),
      ),
    );
  },
);

router.get(
  "/admin/reviews",
  async (request, response): Promise<void> => {
    const query = GetAdminReviewsQueryParams.safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: query.error.message });
      return;
    }
    const rows = await db
      .select({
        id: reviewsTable.id,
        productId: reviewsTable.productId,
        userName: usersTable.name,
        rating: reviewsTable.rating,
        title: reviewsTable.title,
        body: reviewsTable.body,
        status: reviewsTable.status,
        createdAt: reviewsTable.createdAt,
      })
      .from(reviewsTable)
      .innerJoin(usersTable, eq(reviewsTable.userId, usersTable.id))
      .where(
        query.data.status
          ? eq(reviewsTable.status, query.data.status)
          : undefined,
      )
      .orderBy(desc(reviewsTable.createdAt))
      .limit(200);
    response.json(GetAdminReviewsResponse.parse(rows));
  },
);

router.patch(
  "/admin/reviews/:id/moderation",
  async (request, response): Promise<void> => {
    const params = ModerateReviewParams.safeParse(request.params);
    const body = ModerateReviewBody.safeParse(request.body);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    if (!body.success) {
      response.status(400).json({ error: body.error.message });
      return;
    }
    const [review] = await db
      .update(reviewsTable)
      .set({ status: body.data.status })
      .where(eq(reviewsTable.id, params.data.id))
      .returning({
        id: reviewsTable.id,
        productId: reviewsTable.productId,
        userId: reviewsTable.userId,
        rating: reviewsTable.rating,
        title: reviewsTable.title,
        body: reviewsTable.body,
        status: reviewsTable.status,
        createdAt: reviewsTable.createdAt,
      });
    if (!review) {
      response.status(404).json({ error: "Review not found." });
      return;
    }
    const [user] = await db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, review.userId))
      .limit(1);
    response.json(
      ModerateReviewResponse.parse({
        ...review,
        userName: user?.name ?? "Shopora customer",
      }),
    );
  },
);

router.get("/admin/coupons", async (_request, response): Promise<void> => {
  const coupons = await db
    .select()
    .from(couponsTable)
    .orderBy(desc(couponsTable.createdAt));
  response.json(
    GetAdminCouponsResponse.parse(coupons.map(couponView)),
  );
});

router.post(
  "/admin/coupons",
  async (request, response): Promise<void> => {
    const parsed = CreateAdminCouponBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }
    if (parsed.data.type === "percent" && parsed.data.value > 100) {
      response.status(400).json({ error: "Percent discounts cannot exceed 100%." });
      return;
    }
    const [coupon] = await db
      .insert(couponsTable)
      .values({
        ...parsed.data,
        code: parsed.data.code.trim().toUpperCase(),
        minOrder: parsed.data.minOrder ?? 0,
        active: parsed.data.active ?? true,
        usageLimit: parsed.data.usageLimit ?? null,
        expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
      })
      .returning();
    response.status(201).json(CreateAdminCouponResponse.parse(couponView(coupon)));
  },
);

router.patch(
  "/admin/coupons/:id",
  async (request, response): Promise<void> => {
    const params = UpdateAdminCouponParams.safeParse(request.params);
    const body = UpdateAdminCouponBody.safeParse(request.body);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    if (!body.success) {
      response.status(400).json({ error: body.error.message });
      return;
    }
    const [old] = await db
      .select()
      .from(couponsTable)
      .where(eq(couponsTable.id, params.data.id))
      .limit(1);
    if (!old) {
      response.status(404).json({ error: "Coupon not found." });
      return;
    }
    const type = body.data.type ?? old.type;
    const value = body.data.value ?? old.value;
    if (type === "percent" && value > 100) {
      response.status(400).json({ error: "Percent discounts cannot exceed 100%." });
      return;
    }
    const updateValues = {
      ...body.data,
      ...(body.data.code ? { code: body.data.code.trim().toUpperCase() } : {}),
      ...(body.data.expiresAt !== undefined
        ? {
            expiresAt: body.data.expiresAt
              ? new Date(body.data.expiresAt)
              : null,
          }
        : {}),
    };
    const [coupon] = await db
      .update(couponsTable)
      .set(updateValues)
      .where(eq(couponsTable.id, params.data.id))
      .returning();
    response.json(UpdateAdminCouponResponse.parse(couponView(coupon)));
  },
);

router.delete(
  "/admin/coupons/:id",
  async (request, response): Promise<void> => {
    const params = DeleteAdminCouponParams.safeParse(request.params);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    const [redemption] = await db
      .select({ id: couponRedemptionsTable.id })
      .from(couponRedemptionsTable)
      .where(eq(couponRedemptionsTable.couponId, params.data.id))
      .limit(1);
    if (redemption) {
      response.status(409).json({
        error: "A used coupon cannot be deleted; deactivate it instead.",
      });
      return;
    }
    const [deleted] = await db
      .delete(couponsTable)
      .where(eq(couponsTable.id, params.data.id))
      .returning({ id: couponsTable.id });
    if (!deleted) {
      response.status(404).json({ error: "Coupon not found." });
      return;
    }
    response.sendStatus(204);
  },
);

router.get("/admin/reports/sales", async (_request, response): Promise<void> => {
  const firstDay = new Date();
  firstDay.setUTCDate(1);
  firstDay.setUTCHours(0, 0, 0, 0);
  firstDay.setUTCMonth(firstDay.getUTCMonth() - 11);
  const rows = await db
    .select({
      month: sql<string>`to_char(${ordersTable.createdAt}, 'YYYY-MM')`,
      revenue: sql<number>`coalesce(sum(${ordersTable.total}), 0)`,
      orders: count(ordersTable.id),
    })
    .from(ordersTable)
    .where(
      and(
        gte(ordersTable.createdAt, firstDay),
        ne(ordersTable.status, "cancelled"),
      ),
    )
    .groupBy(sql`to_char(${ordersTable.createdAt}, 'YYYY-MM')`)
    .orderBy(sql`to_char(${ordersTable.createdAt}, 'YYYY-MM')`);
  const byMonth = new Map(
    rows.map((row) => [
      row.month,
      { month: row.month, revenue: Number(row.revenue), orders: Number(row.orders) },
    ]),
  );
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(firstDay);
    date.setUTCMonth(firstDay.getUTCMonth() + index);
    const month = date.toISOString().slice(0, 7);
    return byMonth.get(month) ?? { month, revenue: 0, orders: 0 };
  });
  response.json(GetSalesReportResponse.parse(months));
});

router.patch(
  "/admin/users/:id/role",
  async (request, response): Promise<void> => {
    const params = z.object({ id: z.coerce.number().int().min(1) }).safeParse(request.params);
    const body = z.object({ role: z.enum(["customer", "admin"]) }).safeParse(request.body);
    if (!params.success || !body.success) {
      response.status(400).json({ error: "Invalid request." });
      return;
    }
    const [updated] = await db
      .update(usersTable)
      .set({ role: body.data.role, sessionVersion: sql`${usersTable.sessionVersion} + 1` })
      .where(eq(usersTable.id, params.data.id))
      .returning({ id: usersTable.id });
    if (!updated) {
      response.status(404).json({ error: "User not found." });
      return;
    }
    response.sendStatus(204);
  },
);

export default router;
