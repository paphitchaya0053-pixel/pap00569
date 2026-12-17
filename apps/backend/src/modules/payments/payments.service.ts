import crypto from 'node:crypto';
import { getEnv } from '../../config/env.js';
import { withTransaction } from '../../db/pool.js';
import {
  NotFoundError,
  UnauthorizedError,
  UnprocessableEntityError,
  ValidationError,
} from '../../utils/errors.js';
import type { UserRole } from '../../utils/jwt.js';
import { recordAuditLog } from '../audit/audit.service.js';
import * as ordersRepo from '../orders/orders.repository.js';
import * as paymentsRepo from './payments.repository.js';
import { stripeWebhookPayloadSchema } from './payments.schema.js';
import { verifyStripeWebhookSignature } from './stripeSignature.js';

export interface RequestContext {
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

async function createStripeHostedCheckout(params: {
  orderId: string;
  orderNumber: string;
  amountMinor: number;
  currency: string;
}): Promise<{ paymentIntentId: string; checkoutUrl: string }> {
  const env = getEnv();
  const successReturn = `${env.CHECKOUT_SUCCESS_DEEP_LINK}?orderId=${encodeURIComponent(params.orderId)}`;

  if (env.PAYMENT_PROVIDER === 'stripe_sandbox') {
    const paymentIntentId = `pi_sandbox_${crypto.randomBytes(12).toString('hex')}`;
    const checkoutUrl = `https://checkout.stripe.com/c/pay/${paymentIntentId}?order=${encodeURIComponent(
      params.orderNumber
    )}&redirect=${encodeURIComponent(successReturn)}`;
    return { paymentIntentId, checkoutUrl };
  }

  // Live Stripe Checkout Session creation via official REST API (never collects card data on backend)
  const formBody = new URLSearchParams({
    mode: 'payment',
    success_url: successReturn,
    cancel_url: `${env.CHECKOUT_CANCEL_DEEP_LINK}?orderId=${encodeURIComponent(params.orderId)}`,
    'line_items[0][price_data][currency]': params.currency.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(params.amountMinor),
    'line_items[0][price_data][product_data][name]': `Order ${params.orderNumber}`,
    'line_items[0][quantity]': '1',
    'payment_intent_data[metadata][orderId]': params.orderId,
    'metadata[orderId]': params.orderId,
  });

  const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': `checkout-session-${params.orderId}`,
    },
    body: formBody.toString(),
  });

  if (!resp.ok) {
    throw new UnprocessableEntityError(
      'PAYMENT_GATEWAY_ERROR',
      'Unable to initialize hosted payment session'
    );
  }

  const session = (await resp.json()) as {
    id: string;
    payment_intent?: string;
    url?: string;
  };

  if (!session.url) {
    throw new UnprocessableEntityError(
      'PAYMENT_GATEWAY_ERROR',
      'Payment gateway did not return a hosted checkout URL'
    );
  }

  return {
    paymentIntentId: session.payment_intent ?? session.id,
    checkoutUrl: session.url,
  };
}

export async function createHostedCheckoutForOrder(
  actor: { userId: string; role: UserRole },
  orderId: string,
  ctx: RequestContext
) {
  return withTransaction(async (client) => {
    const order = await ordersRepo.findOrderByIdAndUser(orderId, actor.userId, client, true);
    if (!order) {
      throw new NotFoundError('Order not found');
    }

    if (order.status !== 'pending_payment') {
      throw new UnprocessableEntityError(
        'ORDER_NOT_PAYABLE',
        `Order in status '${order.status}' cannot be paid`
      );
    }

    const existing = await paymentsRepo.findLatestPaymentByOrder(order.id, client);
    if (existing && existing.status === 'requires_payment' && existing.checkout_url) {
      return {
        paymentId: existing.id,
        orderId: order.id,
        provider: existing.provider,
        amountMinor: Number(existing.amount_minor),
        currency: existing.currency,
        status: existing.status,
        checkoutUrl: existing.checkout_url,
      };
    }

    const amountMinor = Number(order.total_minor);
    const gateway = await createStripeHostedCheckout({
      orderId: order.id,
      orderNumber: order.order_number,
      amountMinor,
      currency: order.currency,
    });

    const payment = await paymentsRepo.insertPaymentIntent(client, {
      orderId: order.id,
      provider: 'stripe',
      providerPaymentIntentId: gateway.paymentIntentId,
      amountMinor,
      currency: order.currency,
      checkoutUrl: gateway.checkoutUrl,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'PAYMENT_INTENT_CREATED',
        targetType: 'payment',
        targetId: payment.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          orderId: order.id,
          amountMinor,
          provider: 'stripe',
        },
      },
      client
    );

    return {
      paymentId: payment.id,
      orderId: order.id,
      provider: payment.provider,
      amountMinor,
      currency: payment.currency,
      status: payment.status,
      checkoutUrl: gateway.checkoutUrl,
    };
  });
}

export async function getPaymentStatusForOrder(userId: string, orderId: string) {
  const order = await ordersRepo.findOrderByIdAndUser(orderId, userId);
  if (!order) {
    throw new NotFoundError('Order not found');
  }
  const payment = await paymentsRepo.findLatestPaymentByOrder(order.id);
  return {
    orderId: order.id,
    orderNumber: order.order_number,
    orderStatus: order.status,
    totalMinor: Number(order.total_minor),
    currency: order.currency,
    paidAt: order.paid_at ? order.paid_at.toISOString() : null,
    payment: payment
      ? {
          id: payment.id,
          provider: payment.provider,
          status: payment.status,
          failureCode: payment.failure_code,
          paidAt: payment.paid_at ? payment.paid_at.toISOString() : null,
        }
      : null,
  };
}

export async function handleStripeWebhook(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  ctx: RequestContext
): Promise<{ received: true; deduplicated: boolean }> {
  const env = getEnv();

  const signatureValid = verifyStripeWebhookSignature(
    rawBody,
    signatureHeader,
    env.STRIPE_WEBHOOK_SECRET
  );

  if (!signatureValid) {
    await recordAuditLog({
      action: 'WEBHOOK_SIGNATURE_INVALID',
      targetType: 'webhook',
      status: 'failure',
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: { provider: 'stripe' },
    });
    throw new UnauthorizedError(
      'AUTH_WEBHOOK_SIGNATURE_INVALID',
      'Invalid payment webhook signature'
    );
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new ValidationError('Malformed webhook JSON payload');
  }

  const parsed = stripeWebhookPayloadSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new ValidationError('Invalid webhook payload structure');
  }

  const event = parsed.data;

  return withTransaction(async (client) => {
    const webhookDbId = await paymentsRepo.tryInsertWebhookEvent(client, {
      provider: 'stripe',
      eventId: event.id,
      eventType: event.type,
      payload: event,
    });

    if (!webhookDbId) {
      await recordAuditLog(
        {
          action: 'WEBHOOK_REPLAY_IGNORED',
          targetType: 'webhook_event',
          status: 'success',
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          requestId: ctx.requestId,
          metadata: { provider: 'stripe', eventId: event.id },
        },
        client
      );
      return { received: true, deduplicated: true };
    }

    const intentId = event.data.object.id;
    const payment = await paymentsRepo.findPaymentByIntentForUpdate(client, 'stripe', intentId);

    if (!payment) {
      await paymentsRepo.markWebhookEventStatus(client, webhookDbId, 'ignored', 'Unknown payment intent');
      return { received: true, deduplicated: false };
    }

    if (event.type === 'payment_intent.succeeded') {
      const paidAmount = event.data.object.amount_received ?? event.data.object.amount;
      if (paidAmount !== undefined && paidAmount !== Number(payment.amount_minor)) {
        await paymentsRepo.markWebhookEventStatus(
          client,
          webhookDbId,
          'failed',
          'Amount mismatch between webhook and order payment'
        );
        throw new UnprocessableEntityError(
          'PAYMENT_AMOUNT_MISMATCH',
          'Webhook amount does not match payment record'
        );
      }

      await paymentsRepo.markPaymentAndOrderSucceeded(client, payment.id, payment.order_id);
      await paymentsRepo.markWebhookEventStatus(client, webhookDbId, 'processed');

      await recordAuditLog(
        {
          action: 'PAYMENT_SUCCEEDED',
          targetType: 'order',
          targetId: payment.order_id,
          status: 'success',
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          requestId: ctx.requestId,
          metadata: { paymentId: payment.id, eventId: event.id },
        },
        client
      );
      return { received: true, deduplicated: false };
    }

    if (event.type === 'payment_intent.payment_failed') {
      const failureCode = event.data.object.last_payment_error?.code ?? 'payment_failed';
      await paymentsRepo.markPaymentFailed(client, payment.id, failureCode);
      await paymentsRepo.markWebhookEventStatus(client, webhookDbId, 'processed');

      await recordAuditLog(
        {
          action: 'PAYMENT_FAILED',
          targetType: 'order',
          targetId: payment.order_id,
          status: 'failure',
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          requestId: ctx.requestId,
          metadata: { paymentId: payment.id, eventId: event.id, failureCode },
        },
        client
      );
      return { received: true, deduplicated: false };
    }

    await paymentsRepo.markWebhookEventStatus(client, webhookDbId, 'ignored');
    return { received: true, deduplicated: false };
  });
}
