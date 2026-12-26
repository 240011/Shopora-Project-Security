import { randomBytes } from "node:crypto";
import { Router, type IRouter } from "express";
import {
  and,
  desc,
  eq,
  gte,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import {
  CheckoutBody,
  CheckoutResponse,
  GetOrderParams,
  GetOrderResponse,
  GetOrdersResponse,
  ValidateCouponBody,
  ValidateCouponResponse,
} from "@workspace/api-zod";
import {
  cartItemsTable,
  couponRedemptionsTable,
  couponsTable,
  db,
  inventoryLogsTable,
  orderItemsTable,
  ordersTable,
  productsTable,
} from "@workspace/db";
import { requireAuth } from "../../shared/utils/auth";
import {
  couponDiscount,
  couponIsUsable,
  getCartForUser,
  getCouponByCode,
  getOrderById,
  roundMoney,
  shippingFor,
} from "../../shared/utils/store";

const router: IRouter = Router();

class CheckoutFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

router.post(
  "/coupons/validate",
  requireAuth,
  async (request, response): Promise<void> => {
    const parsed = ValidateCouponBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }
    const cart = await getCartForUser(request.shoporaUser!.id);
    const coupon = await getCouponByCode(parsed.data.code.trim());
    const [redemption] = coupon
      ? await db
          .select({ id: couponRedemptionsTable.id })
          .from(couponRedemptionsTable)
          .where(
            and(
              eq(couponRedemptionsTable.couponId, coupon.id),
              eq(couponRedemptionsTable.userId, request.shoporaUser!.id),
            ),
          )
          .limit(1)
      : [];
    const valid = couponIsUsable(coupon, cart.subtotal) && !redemption;
    const message = valid
      ? "Coupon applied."
      : !coupon || !coupon.active
        ? "This coupon is not available."
        : redemption
          ? "This coupon has already been used on your account."
          : coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()
            ? "This coupon has expired."
            : coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit
              ? "This coupon has reached its usage limit."
              : `Add NPR ${roundMoney(Math.max(0, coupon.minOrder - cart.subtotal))} to use this coupon.`;
    response.json(
      ValidateCouponResponse.parse({
        valid,
        code: coupon?.code ?? parsed.data.code.trim().toUpperCase(),
        discount: valid ? couponDiscount(coupon, cart.subtotal) : 0,
        message,
      }),
    );
  },
);

router.post(
  "/checkout",
  requireAuth,
  async (request, response): Promise<void> => {
    const parsed = CheckoutBody.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.message });
      return;
    }
    const userId = request.shoporaUser!.id;

    const [previousOrder] = await db
      .select({ id: ordersTable.id })
      .from(ordersTable)
      .where(
        and(
          eq(ordersTable.userId, userId),
          eq(ordersTable.idempotencyKey, parsed.data.idempotencyKey),
        ),
      )
      .limit(1);
    if (previousOrder) {
      const result = await getOrderById(previousOrder.id);
      if (result) {
        response.status(201).json(CheckoutResponse.parse(result));
        return;
      }
    }

    try {
      const orderId = await db.transaction(async (tx) => {
        const cartRows = await tx
          .select({ cart: cartItemsTable, product: productsTable })
          .from(cartItemsTable)
          .innerJoin(productsTable, eq(cartItemsTable.productId, productsTable.id))
          .where(
            and(
              eq(cartItemsTable.userId, userId),
              eq(productsTable.active, true),
            ),
          );
        if (cartRows.length === 0) {
          throw new CheckoutFailure("Your cart is empty.", 400);
        }

        const subtotal = roundMoney(
          cartRows.reduce(
            (sum, { cart, product }) => sum + product.price * cart.quantity,
            0,
          ),
        );
        let coupon:
          | typeof couponsTable.$inferSelect
          | undefined;
        let discount = 0;
        if (parsed.data.couponCode?.trim()) {
          const [foundCoupon] = await tx
            .select()
            .from(couponsTable)
            .where(eq(couponsTable.code, parsed.data.couponCode.trim().toUpperCase()))
            .limit(1);
          coupon = foundCoupon;
          if (!couponIsUsable(coupon, subtotal)) {
            throw new CheckoutFailure("This coupon is no longer valid.", 409);
          }
          const [redemption] = await tx
            .select({ id: couponRedemptionsTable.id })
            .from(couponRedemptionsTable)
            .where(
              and(
                eq(couponRedemptionsTable.couponId, coupon.id),
                eq(couponRedemptionsTable.userId, userId),
              ),
            )
            .limit(1);
          if (redemption) {
            throw new CheckoutFailure(
              "This coupon has already been used on your account.",
              409,
            );
          }
          discount = couponDiscount(coupon, subtotal);
        }

        const shipping = shippingFor(subtotal);
        const total = roundMoney(Math.max(0, subtotal + shipping - discount));
        const address = parsed.data.address;
        const [order] = await tx
          .insert(ordersTable)
          .values({
            code: `SH-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`,
            userId,
            subtotal,
            shipping,
            discount,
            total,
            couponCode: coupon?.code ?? null,
            idempotencyKey: parsed.data.idempotencyKey,
            addressLabel: address.label || "Delivery",
            addressFirstName: address.firstName,
            addressLastName: address.lastName,
            addressPhone: address.phone,
            addressLine1: address.line1,
            addressLine2: address.line2 ?? null,
            addressCity: address.city,
            addressRegion: address.region,
            addressPostalCode: address.postalCode,
            addressCountry: address.country,
          })
          .returning();
        if (!order) {
          throw new CheckoutFailure("Unable to create your order.", 500);
        }

        for (const { cart, product } of cartRows) {
          const [updated] = await tx
            .update(productsTable)
            .set({ stock: sql`${productsTable.stock} - ${cart.quantity}` })
            .where(
              and(
                eq(productsTable.id, product.id),
                eq(productsTable.active, true),
                gte(productsTable.stock, cart.quantity),
              ),
            )
            .returning({ id: productsTable.id });
          if (!updated) {
            throw new CheckoutFailure(
              `${product.name} no longer has enough stock. Refresh your cart and try again.`,
              409,
            );
          }
          await tx.insert(orderItemsTable).values({
            orderId: order.id,
            productId: product.id,
            productName: product.name,
            imageUrl: product.imageUrl,
            quantity: cart.quantity,
            unitPrice: product.price,
            size: cart.size || null,
            color: cart.color || null,
          });
          await tx.insert(inventoryLogsTable).values({
            productId: product.id,
            userId,
            delta: -cart.quantity,
            reason: "order_placed",
            note: order.code,
          });
        }

        if (coupon) {
          const [updatedCoupon] = await tx
            .update(couponsTable)
            .set({ usedCount: sql`${couponsTable.usedCount} + 1` })
            .where(
              and(
                eq(couponsTable.id, coupon.id),
                or(
                  isNull(couponsTable.usageLimit),
                  lt(couponsTable.usedCount, couponsTable.usageLimit),
                ),
              ),
            )
            .returning({ id: couponsTable.id });
          if (!updatedCoupon) {
            throw new CheckoutFailure("This coupon has reached its usage limit.", 409);
          }
          await tx.insert(couponRedemptionsTable).values({
            couponId: coupon.id,
            userId,
            orderId: order.id,
          });
        }

        await tx
          .delete(cartItemsTable)
          .where(eq(cartItemsTable.userId, userId));
        return order.id;
      });

      const result = await getOrderById(orderId);
      if (!result) {
        response.status(500).json({ error: "Order created but could not be loaded." });
        return;
      }
      response.status(201).json(CheckoutResponse.parse(result));
    } catch (error) {
      if (error instanceof CheckoutFailure) {
        response.status(error.status).json({ error: error.message });
        return;
      }
      const errorCode =
        typeof error === "object" && error !== null && "code" in error
          ? String(error.code)
          : "";
      if (errorCode === "23505") {
        const [duplicate] = await db
          .select({ id: ordersTable.id })
          .from(ordersTable)
          .where(
            and(
              eq(ordersTable.userId, userId),
              eq(ordersTable.idempotencyKey, parsed.data.idempotencyKey),
            ),
          )
          .limit(1);
        if (duplicate) {
          const result = await getOrderById(duplicate.id);
          if (result) {
            response.status(201).json(CheckoutResponse.parse(result));
            return;
          }
        }
      }
      request.log.error({ error }, "Checkout failed");
      response.status(500).json({ error: "Unable to place the order right now." });
    }
  },
);

router.get("/orders", requireAuth, async (request, response): Promise<void> => {
  const rows = await db
    .select({ id: ordersTable.id })
    .from(ordersTable)
    .where(eq(ordersTable.userId, request.shoporaUser!.id))
    .orderBy(desc(ordersTable.createdAt));
  const orders = await Promise.all(rows.map((row) => getOrderById(row.id)));
  response.json(GetOrdersResponse.parse(orders.filter(Boolean)));
});

router.get(
  "/orders/:id",
  requireAuth,
  async (request, response): Promise<void> => {
    const params = GetOrderParams.safeParse(request.params);
    if (!params.success) {
      response.status(400).json({ error: params.error.message });
      return;
    }
    const [row] = await db
      .select({ id: ordersTable.id, userId: ordersTable.userId })
      .from(ordersTable)
      .where(eq(ordersTable.id, params.data.id))
      .limit(1);
    if (
      !row ||
      (row.userId !== request.shoporaUser!.id &&
        request.shoporaUser!.role !== "admin")
    ) {
      response.status(404).json({ error: "Order not found." });
      return;
    }
    const order = await getOrderById(row.id);
    response.json(GetOrderResponse.parse(order));
  },
);

export default router;
