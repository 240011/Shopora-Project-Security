import { Router, type IRouter } from "express";
import { and, desc, eq, sum } from "drizzle-orm";
import {
  CreateProductReviewBody,
  CreateProductReviewParams,
  CreateProductReviewResponse,
  GetCategoriesResponse,
  GetProductParams,
  GetProductResponse,
  GetProductReviewsParams,
  GetProductReviewsResponse,
  GetProductsQueryParams,
  GetProductsResponse,
  GetStorefrontSummaryResponse,
} from "@workspace/api-zod";
import {
  db,
  orderItemsTable,
  ordersTable,
  reviewsTable,
  usersTable,
} from "@workspace/db";
import { requireAuth } from "../../shared/utils/auth";
import {
  getCategories,
  getProductById,
  getProductPage,
} from "../../shared/utils/store";

const router: IRouter = Router();

router.get("/storefront/summary", async (_request, response): Promise<void> => {
  const categories = await getCategories();
  const productPage = await getProductPage({ page: 1, pageSize: 36 });
  const products = productPage.items;
  const bestSelling = await db
    .select({
      productId: orderItemsTable.productId,
      sold: sum(orderItemsTable.quantity),
    })
    .from(orderItemsTable)
    .innerJoin(ordersTable, eq(orderItemsTable.orderId, ordersTable.id))
    .where(eq(ordersTable.status, "delivered"))
    .groupBy(orderItemsTable.productId);

  const soldCounts = new Map<number, number>();
  for (const item of bestSelling) {
    soldCounts.set(
      item.productId,
      (soldCounts.get(item.productId) ?? 0) + Number(item.sold ?? 0),
    );
  }
  const bestsellerIds = new Set([...soldCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([id]) => id));
  const bestSellers = products
    .filter((product) => bestsellerIds.has(product.id))
    .sort((a, b) => (soldCounts.get(b.id) ?? 0) - (soldCounts.get(a.id) ?? 0));
  const trending = [...products]
    .sort((a, b) => Number(b.featured) - Number(a.featured) || b.rating - a.rating)
    .slice(0, 4);
  const newArrivals = [...products]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 4);

  response.json(
    GetStorefrontSummaryResponse.parse({
      categories,
      trending,
      newArrivals,
      bestSellers,
    }),
  );
});

router.get("/categories", async (_request, response): Promise<void> => {
  response.json(GetCategoriesResponse.parse(await getCategories()));
});

router.get("/products", async (request, response): Promise<void> => {
  const parsed = GetProductsQueryParams.safeParse(request.query);
  if (!parsed.success) {
    response.status(400).json({ error: parsed.error.message });
    return;
  }
  const page = await getProductPage(parsed.data);
  response.json(GetProductsResponse.parse(page));
});

router.get("/products/:id", async (request, response): Promise<void> => {
  const parsed = GetProductParams.safeParse(request.params);
  if (!parsed.success) {
    response.status(400).json({ error: parsed.error.message });
    return;
  }
  const product = await getProductById(parsed.data.id);
  if (!product) {
    response.status(404).json({ error: "Product not found." });
    return;
  }
  response.json(GetProductResponse.parse(product));
});

router.get(
  "/products/:id/reviews",
  async (request, response): Promise<void> => {
    const parsed = GetProductReviewsParams.safeParse(request.params);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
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
        and(
          eq(reviewsTable.productId, parsed.data.id),
          eq(reviewsTable.status, "approved"),
        ),
      )
      .orderBy(desc(reviewsTable.createdAt));
    response.json(GetProductReviewsResponse.parse(rows));
  },
);

router.post(
  "/products/:id/reviews",
  requireAuth,
  async (request, response): Promise<void> => {
    const params = CreateProductReviewParams.safeParse(request.params);
    const body = CreateProductReviewBody.safeParse(request.body);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    if (!body.success) {
      response.status(400).json({ error: body.error.message });
      return;
    }

    const product = await getProductById(params.data.id);
    if (!product) {
      response.status(404).json({ error: "Product not found." });
      return;
    }
    const [existing] = await db
      .select({ id: reviewsTable.id })
      .from(reviewsTable)
      .where(
        and(
          eq(reviewsTable.productId, product.id),
          eq(reviewsTable.userId, request.shoporaUser!.id),
        ),
      )
      .limit(1);
    if (existing) {
      response.status(409).json({ error: "You have already reviewed this product." });
      return;
    }

    const [review] = await db
      .insert(reviewsTable)
      .values({
        productId: product.id,
        userId: request.shoporaUser!.id,
        ...body.data,
        status: "pending",
      })
      .returning();
    const [user] = await db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, request.shoporaUser!.id))
      .limit(1);
    response.status(201).json(
      CreateProductReviewResponse.parse({
        ...review,
        userName: user?.name ?? "Shopora customer",
      }),
    );
  },
);

export default router;
