import crypto from 'node:crypto';
import { withTransaction } from '../../db/pool.js';
import { hashSha256Hex } from '../../utils/crypto.js';
import {
  ConflictError,
  NotFoundError,
  UnprocessableEntityError,
} from '../../utils/errors.js';
import type { UserRole } from '../../utils/jwt.js';
import * as addressesRepo from '../addresses/addresses.repository.js';
import { recordAuditLog } from '../audit/audit.service.js';
import * as cartRepo from '../cart/cart.repository.js';
import { validateAndComputeCoupon } from '../cart/cart.service.js';
import { calculateOrderTotals } from '../cart/pricing.js';
import { assertOrderTransition } from './orderStateMachine.js';
import * as ordersRepo from './orders.repository.js';
import type { CancelOrderInput, CheckoutInput } from './orders.schema.js';

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `ORD-${datePart}-${randomPart}`;
}

export function mapOrderToDto(order: ordersRepo.OrderRow, items: ordersRepo.OrderItemRow[]) {
  return {
    id: order.id,
    orderNumber: order.order_number,
    status: order.status,
    currency: order.currency,
    subtotalMinor: Number(order.subtotal_minor),
    discountMinor: Number(order.discount_minor),
    shippingMinor: Number(order.shipping_minor),
    taxMinor: Number(order.tax_minor),
    totalMinor: Number(order.total_minor),
    shippingAddress: order.shipping_address_snapshot,
    expiresAt: order.expires_at ? order.expires_at.toISOString() : null,
    paidAt: order.paid_at ? order.paid_at.toISOString() : null,
    cancelledAt: order.cancelled_at ? order.cancelled_at.toISOString() : null,
    createdAt: order.created_at.toISOString(),
    items: items.map((item) => ({
      id: item.id,
      skuId: item.sku_id,
      productName: item.product_name_snapshot,
      skuCode: item.sku_code_snapshot,
      unitPriceMinor: Number(item.unit_price_minor),
      quantity: item.quantity,
      lineTotalMinor: Number(item.line_total_minor),
    })),
  };
}

export async function checkoutFromCart(
  actor: { userId: string; role: UserRole },
  input: CheckoutInput,
  idempotencyKey: string,
  ctx: { ipAddress: string | null; userAgent: string | null; requestId: string | null }
) {
  const requestHash = hashSha256Hex(
    JSON.stringify({ addressId: input.addressId, couponCode: input.couponCode ?? null })
  );

  return withTransaction(async (client) => {
    const idem = await ordersRepo.acquireIdempotencyKey(client, {
      userId: actor.userId,
      scope: 'checkout_order',
      idempotencyKey,
      requestHash,
    });

    if (idem.request_hash !== requestHash) {
      throw new ConflictError(
        'IDEMPOTENCY_KEY_CONFLICT',
        'Idempotency-Key was already used with a different checkout payload'
      );
    }

    if (idem.response_status !== null && idem.response_body !== null) {
      return {
        order: idem.response_body as ReturnType<typeof mapOrderToDto>,
        idempotentReplay: true,
      };
    }

    // 1. Verify shipping address ownership (anti-IDOR)
    const address = await addressesRepo.findByIdAndUser(input.addressId, actor.userId, client);
    if (!address) {
      throw new NotFoundError('Shipping address not found');
    }

    // 2. Load cart items sorted deterministically by sku_id ASC
    const cartItems = await cartRepo.listCartItemDetails(actor.userId, client);
    if (cartItems.length === 0) {
      throw new UnprocessableEntityError('CART_EMPTY', 'Your shopping cart is empty');
    }

    // 3. Atomic stock decrement in deterministic order (prevents overselling & deadlocks)
    const orderLines: Array<{
      skuId: string;
      productName: string;
      skuCode: string;
      unitPriceMinor: number;
      quantity: number;
      lineTotalMinor: number;
    }> = [];

    for (const item of cartItems) {
      const decremented = await ordersRepo.lockAndDecrementSkuStock(
        client,
        item.sku_id,
        item.quantity
      );
      if (!decremented) {
        throw new ConflictError(
          'INSUFFICIENT_STOCK',
          `Insufficient stock for SKU ${item.sku_code}`
        );
      }
      const unitPriceMinor = Number(item.price_minor);
      orderLines.push({
        skuId: item.sku_id,
        productName: item.product_name,
        skuCode: item.sku_code,
        unitPriceMinor,
        quantity: item.quantity,
        lineTotalMinor: unitPriceMinor * item.quantity,
      });
    }

    const subtotalMinor = orderLines.reduce((sum, l) => sum + l.lineTotalMinor, 0);

    // 4. Server-side coupon validation + atomic quota increment
    let couponId: string | null = null;
    let discountMinor = 0;
    if (input.couponCode) {
      const validated = await validateAndComputeCoupon({
        userId: actor.userId,
        couponCode: input.couponCode,
        subtotalMinor,
        client,
        forUpdate: true,
      });
      const incremented = await ordersRepo.incrementCouponUsage(client, validated.coupon.id);
      if (!incremented) {
        throw new UnprocessableEntityError('COUPON_QUOTA_EXHAUSTED', 'Coupon quota exhausted');
      }
      couponId = validated.coupon.id;
      discountMinor = validated.discountMinor;
    }

    // 5. Server-side totals calculation
    const pricing = calculateOrderTotals({ subtotalMinor, discountMinor });

    const addressSnapshot = {
      label: address.label,
      recipientName: address.recipient_name,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      subdistrict: address.subdistrict,
      district: address.district,
      province: address.province,
      postalCode: address.postal_code,
      countryCode: address.country_code,
    };

    const order = await ordersRepo.insertOrder(client, {
      orderNumber: generateOrderNumber(),
      userId: actor.userId,
      couponId,
      subtotalMinor: pricing.subtotalMinor,
      discountMinor: pricing.discountMinor,
      shippingMinor: pricing.shippingMinor,
      taxMinor: pricing.taxMinor,
      totalMinor: pricing.totalMinor,
      shippingAddressSnapshot: addressSnapshot,
      expiresAt: new Date(Date.now() + 30 * 60_000),
    });

    const insertedItems = await ordersRepo.insertOrderItems(client, order.id, orderLines);

    await cartRepo.clearCart(actor.userId, client);

    const dto = mapOrderToDto(order, insertedItems);
    await ordersRepo.saveIdempotencyResponse(client, idem.id, 201, dto);

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'ORDER_CREATED',
        targetType: 'order',
        targetId: order.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          orderNumber: order.order_number,
          totalMinor: pricing.totalMinor,
          itemCount: insertedItems.length,
        },
      },
      client
    );

    return {
      order: dto,
      idempotentReplay: false,
    };
  });
}

export async function listMyOrders(userId: string, page: number, limit: number) {
  const { items, total } = await ordersRepo.listOrdersByUser(userId, page, limit);
  return {
    items: items.map((o) => mapOrderToDto(o, [])),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getMyOrderDetail(userId: string, orderId: string) {
  const order = await ordersRepo.findOrderByIdAndUser(orderId, userId);
  if (!order) {
    throw new NotFoundError('Order not found');
  }
  const items = await ordersRepo.findOrderItems(order.id);
  return mapOrderToDto(order, items);
}

export async function cancelMyOrder(
  actor: { userId: string; role: UserRole },
  orderId: string,
  input: CancelOrderInput,
  ctx: { ipAddress: string | null; userAgent: string | null; requestId: string | null }
) {
  return withTransaction(async (client) => {
    const order = await ordersRepo.findOrderByIdAndUser(orderId, actor.userId, client, true);
    if (!order) {
      throw new NotFoundError('Order not found');
    }

    if (order.status !== 'pending_payment') {
      throw new UnprocessableEntityError(
        'ORDER_CANNOT_BE_CANCELLED',
        'Customers may only cancel orders while payment is pending'
      );
    }

    assertOrderTransition(order.status, 'cancelled');

    const items = await ordersRepo.findOrderItems(order.id, client);
    for (const item of items) {
      await ordersRepo.restoreSkuStock(client, item.sku_id, item.quantity);
    }

    if (order.coupon_id) {
      await ordersRepo.decrementCouponUsage(client, order.coupon_id);
    }

    const updatedOrder = await ordersRepo.markOrderCancelled(client, order.id);

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'ORDER_CANCELLED',
        targetType: 'order',
        targetId: order.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          orderNumber: order.order_number,
          reasonProvided: Boolean(input.reason),
        },
      },
      client
    );

    return mapOrderToDto(updatedOrder, items);
  });
}
