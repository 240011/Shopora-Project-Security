import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import {
  AddCartItemBody,
  AddCartItemResponse,
  GetCartResponse,
  GetWishlistResponse,
  RemoveCartItemParams,
  RemoveCartItemResponse,
  RemoveWishlistItemParams,
  UpdateCartItemBody,
  UpdateCartItemParams,
  UpdateCartItemResponse,
  AddWishlistItemParams,
  AddWishlistItemResponse,
} from "@workspace/api-zod";
import {
  cartItemsTable,
  categoriesTable,
  db,
  productsTable,
  wishlistTable,
} from "@workspace/db";
import { requireAuth } from "../../shared/utils/auth";
import {
  getCartForUser,
  getProductById,
  productFields,
  toProducts,
  type ProductRow,
} from "../../shared/utils/store";

const router: IRouter = Router();

router.get("/cart", requireAuth, async (request, response): Promise<void> => {
  const cart = await getCartForUser(request.shoporaUser!.id);
  response.json(GetCartResponse.parse(cart));
});

router.post(
  "/cart/items",
  requireAuth,
  async (request, response): Promise<void> => {
    const parsed = AddCartItemBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }
    const { productId, quantity } = parsed.data;
    const product = await getProductById(productId);
    if (!product) {
      response.status(404).json({ error: "Product not found." });
      return;
    }
    if (quantity > product.stock) {
      response.status(409).json({ error: "There is not enough stock for that quantity." });
      return;
    }
    if (
      (parsed.data.size && !product.sizes.includes(parsed.data.size)) ||
      (parsed.data.color && !product.colors.includes(parsed.data.color))
    ) {
      response.status(400).json({ error: "That product option is not available." });
      return;
    }

    const size = parsed.data.size ?? "";
    const color = parsed.data.color ?? "";
    const userId = request.shoporaUser!.id;
    const [existing] = await db
      .select()
      .from(cartItemsTable)
      .where(
        and(
          eq(cartItemsTable.userId, userId),
          eq(cartItemsTable.productId, productId),
          eq(cartItemsTable.size, size),
          eq(cartItemsTable.color, color),
        ),
      )
      .limit(1);
    const nextQuantity = (existing?.quantity ?? 0) + quantity;
    if (nextQuantity > 20 || nextQuantity > product.stock) {
      response.status(409).json({ error: "The cart quantity exceeds available stock." });
      return;
    }
    if (existing) {
      await db
        .update(cartItemsTable)
        .set({ quantity: nextQuantity })
        .where(eq(cartItemsTable.id, existing.id));
    } else {
      await db.insert(cartItemsTable).values({
        userId,
        productId,
        quantity,
        size,
        color,
      });
    }
    response.status(201).json(
      AddCartItemResponse.parse(await getCartForUser(userId)),
    );
  },
);

router.patch(
  "/cart/items/:id",
  requireAuth,
  async (request, response): Promise<void> => {
    const params = UpdateCartItemParams.safeParse(request.params);
    const body = UpdateCartItemBody.safeParse(request.body);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    if (!body.success) {
      response.status(400).json({ error: body.error.message });
      return;
    }
    const userId = request.shoporaUser!.id;
    const [line] = await db
      .select()
      .from(cartItemsTable)
      .where(
        and(
          eq(cartItemsTable.id, params.data.id),
          eq(cartItemsTable.userId, userId),
        ),
      )
      .limit(1);
    if (!line) {
      response.status(404).json({ error: "Cart item not found." });
      return;
    }
    const product = await getProductById(line.productId);
    if (!product || body.data.quantity > product.stock) {
      response.status(409).json({ error: "The requested quantity is not available." });
      return;
    }
    await db
      .update(cartItemsTable)
      .set({ quantity: body.data.quantity })
      .where(eq(cartItemsTable.id, line.id));
    response.json(
      UpdateCartItemResponse.parse(await getCartForUser(userId)),
    );
  },
);

router.delete(
  "/cart/items/:id",
  requireAuth,
  async (request, response): Promise<void> => {
    const params = RemoveCartItemParams.safeParse(request.params);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    const userId = request.shoporaUser!.id;
    const deleted = await db
      .delete(cartItemsTable)
      .where(
        and(
          eq(cartItemsTable.id, params.data.id),
          eq(cartItemsTable.userId, userId),
        ),
      )
      .returning({ id: cartItemsTable.id });
    if (!deleted.length) {
      response.status(404).json({ error: "Cart item not found." });
      return;
    }
    response.json(
      RemoveCartItemResponse.parse(await getCartForUser(userId)),
    );
  },
);

router.get(
  "/wishlist",
  requireAuth,
  async (request, response): Promise<void> => {
    const rows = await db
      .select(productFields)
      .from(wishlistTable)
      .innerJoin(productsTable, eq(wishlistTable.productId, productsTable.id))
      .innerJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
      .where(
        and(
          eq(wishlistTable.userId, request.shoporaUser!.id),
          eq(productsTable.active, true),
        ),
      );
    response.json(
      GetWishlistResponse.parse(await toProducts(rows as ProductRow[])),
    );
  },
);

router.post(
  "/wishlist/:productId",
  requireAuth,
  async (request, response): Promise<void> => {
    const params = AddWishlistItemParams.safeParse(request.params);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    const product = await getProductById(params.data.productId);
    if (!product) {
      response.status(404).json({ error: "Product not found." });
      return;
    }
    await db
      .insert(wishlistTable)
      .values({
        userId: request.shoporaUser!.id,
        productId: product.id,
      })
      .onConflictDoNothing();
    response.sendStatus(204);
  },
);

router.delete(
  "/wishlist/:productId",
  requireAuth,
  async (request, response): Promise<void> => {
    const params = RemoveWishlistItemParams.safeParse(request.params);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    await db
      .delete(wishlistTable)
      .where(
        and(
          eq(wishlistTable.userId, request.shoporaUser!.id),
          eq(wishlistTable.productId, params.data.productId),
        ),
      );
    response.sendStatus(204);
  },
);

export default router;
