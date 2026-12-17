import type { PoolClient } from 'pg';
import { query } from '../../db/pool.js';

export interface PaymentRow {
  id: string;
  order_id: string;
  provider: string;
  provider_payment_intent_id: string;
  amount_minor: string;
  currency: string;
  status: 'requires_payment' | 'processing' | 'succeeded' | 'failed' | 'cancelled' | 'refunded';
  failure_code: string | null;
  checkout_url: string | null;
  paid_at: Date | null;
  created_at: Date;
}

export async function findLatestPaymentByOrder(
  orderId: string,
  client?: PoolClient
): Promise<PaymentRow | null> {
  const sql = `
    SELECT id, order_id, provider, provider_payment_intent_id,
           amount_minor::text, currency, status, failure_code,
           checkout_url, paid_at, created_at
    FROM payments
    WHERE order_id = $1
    ORDER BY created_at DESC
    LIMIT 1
  `;
  const res = client
    ? await client.query<PaymentRow>(sql, [orderId])
    : await query<PaymentRow>(sql, [orderId]);
  return res.rows[0] ?? null;
}

export async function insertPaymentIntent(
  client: PoolClient,
  input: {
    orderId: string;
    provider: string;
    providerPaymentIntentId: string;
    amountMinor: number;
    currency: string;
    checkoutUrl: string;
  }
): Promise<PaymentRow> {
  const res = await client.query<PaymentRow>(
    `INSERT INTO payments (
       order_id, provider, provider_payment_intent_id,
       amount_minor, currency, status, checkout_url
     ) VALUES ($1, $2, $3, $4, $5, 'requires_payment', $6)
     RETURNING id, order_id, provider, provider_payment_intent_id,
               amount_minor::text, currency, status, failure_code,
               checkout_url, paid_at, created_at`,
    [
      input.orderId,
      input.provider,
      input.providerPaymentIntentId,
      input.amountMinor,
      input.currency,
      input.checkoutUrl,
    ]
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error('Failed to create payment record');
  }
  return row;
}

export async function tryInsertWebhookEvent(
  client: PoolClient,
  input: {
    provider: string;
    eventId: string;
    eventType: string;
    payload: unknown;
  }
): Promise<string | null> {
  const res = await client.query<{ id: string }>(
    `INSERT INTO webhook_events (
       provider, event_id, event_type, signature_verified, payload, status
     ) VALUES ($1, $2, $3, TRUE, $4::jsonb, 'received')
     ON CONFLICT (provider, event_id) DO NOTHING
     RETURNING id`,
    [input.provider, input.eventId, input.eventType, JSON.stringify(input.payload)]
  );
  return res.rows[0]?.id ?? null;
}

export async function markWebhookEventStatus(
  client: PoolClient,
  webhookDbId: string,
  status: 'processed' | 'failed' | 'ignored',
  errorMessage: string | null = null
): Promise<void> {
  await client.query(
    `UPDATE webhook_events
     SET status = $2,
         error_message = $3,
         processed_at = NOW()
     WHERE id = $1`,
    [webhookDbId, status, errorMessage]
  );
}

export async function findPaymentByIntentForUpdate(
  client: PoolClient,
  provider: string,
  paymentIntentId: string
): Promise<PaymentRow | null> {
  const res = await client.query<PaymentRow>(
    `SELECT id, order_id, provider, provider_payment_intent_id,
            amount_minor::text, currency, status, failure_code,
            checkout_url, paid_at, created_at
     FROM payments
     WHERE provider = $1
       AND provider_payment_intent_id = $2
     LIMIT 1
     FOR UPDATE`,
    [provider, paymentIntentId]
  );
  return res.rows[0] ?? null;
}

export async function markPaymentAndOrderSucceeded(
  client: PoolClient,
  paymentId: string,
  orderId: string
): Promise<void> {
  await client.query(
    `UPDATE payments
     SET status = 'succeeded',
         paid_at = NOW()
     WHERE id = $1`,
    [paymentId]
  );

  await client.query(
    `UPDATE orders
     SET status = 'paid',
         paid_at = NOW()
     WHERE id = $1
       AND status = 'pending_payment'`,
    [orderId]
  );
}

export async function markPaymentFailed(
  client: PoolClient,
  paymentId: string,
  failureCode: string | null
): Promise<void> {
  await client.query(
    `UPDATE payments
     SET status = 'failed',
         failure_code = $2
     WHERE id = $1`,
    [paymentId, failureCode]
  );
}
