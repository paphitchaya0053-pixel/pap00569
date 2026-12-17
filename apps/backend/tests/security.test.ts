import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import type { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

// Configure test environment before importing app modules
Object.assign(process.env, {
  NODE_ENV: 'test',
  APP_ENV: 'dev',
  PORT: '4000',
  TRUST_PROXY: '0',
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgresql://postgres:testonly@localhost:5432/ecommerce_test',
  DATABASE_SSL: 'false',
  DATABASE_POOL_MAX: '5',
  CORS_ALLOWED_ORIGINS: 'http://localhost:8081',
  JWT_ACCESS_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  JWT_ISSUER: 'secure-ecommerce-api',
  JWT_AUDIENCE: 'secure-ecommerce-mobile',
  JWT_ACCESS_TTL_SECONDS: '900',
  REFRESH_TOKEN_TTL_DAYS: '30',
  OTP_PEPPER: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
  OTP_TTL_MINUTES: '10',
  MAX_FAILED_LOGIN_ATTEMPTS: '5',
  LOCKOUT_DURATION_MINUTES: '15',
  CURRENT_PRIVACY_POLICY_VERSION: '2026-01-v1',
  CURRENT_TOS_VERSION: '2026-01-v1',
  STORAGE_PROVIDER: 'local_sandbox',
  STORAGE_BUCKET: 'test-bucket',
  STORAGE_PUBLIC_BASE_URL: 'https://cdn-staging.example.com',
  STORAGE_MAX_FILE_BYTES: '1048576',
  PAYMENT_PROVIDER: 'stripe_sandbox',
  STRIPE_SECRET_KEY: 'sk_test_sandbox_placeholder_key',
  STRIPE_WEBHOOK_SECRET: 'whsec_test_secret_0123456789abcdef0123456789abcdef',
  CHECKOUT_SUCCESS_DEEP_LINK: 'secureshop://checkout/result',
  CHECKOUT_CANCEL_DEEP_LINK: 'secureshop://checkout/cancel',
  VAT_BPS: '700',
  FLAT_SHIPPING_MINOR: '5000',
  FREE_SHIPPING_THRESHOLD_MINOR: '100000',
});

import { resetEnvCacheForTesting } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { setPoolForTesting } from '../src/db/pool.js';
import { signStripeWebhookPayload } from '../src/modules/payments/stripeSignature.js';
import { hashSha256Hex } from '../src/utils/crypto.js';
import { signAccessToken } from '../src/utils/jwt.js';

resetEnvCacheForTesting();

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const ADMIN_USER = '33333333-3333-4333-8333-333333333333';
const SESSION_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SESSION_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SESSION_ADMIN = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ADDRESS_A = '44444444-4444-4444-8444-444444444444';
const ADDRESS_B = '55555555-5555-4555-8555-555555555555';
const PRODUCT_1 = '66666666-6666-4666-8666-666666666666';
const SKU_LIMITED = '77777777-7777-4777-8777-777777777777';
const ORDER_B = '88888888-8888-4888-8888-888888888888';
const REVIEW_B = '99999999-9999-4999-8999-999999999999';
const PAYMENT_1 = 'abababab-abab-4bab-8bab-abababababab';
const INTENT_1 = 'pi_sandbox_test_intent_001';

/**
 * In-memory PostgreSQL Pool harness with genuine async transaction mutex
 * so concurrency / race-condition tests execute atomically against Express routes.
 */
class InMemoryPgHarness {
  public skuStockQty = 1;
  public orders: Array<{
    id: string;
    order_number: string;
    user_id: string;
    status: string;
    total_minor: string;
  }> = [
    {
      id: ORDER_B,
      order_number: 'ORD-USERB-001',
      user_id: USER_B,
      status: 'pending_payment',
      total_minor: '53500',
    },
  ];
  public payments: Array<{
    id: string;
    order_id: string;
    provider: string;
    provider_payment_intent_id: string;
    amount_minor: string;
    currency: string;
    status: string;
    failure_code: string | null;
    checkout_url: string | null;
    paid_at: Date | null;
    created_at: Date;
  }> = [
    {
      id: PAYMENT_1,
      order_id: ORDER_B,
      provider: 'stripe',
      provider_payment_intent_id: INTENT_1,
      amount_minor: '53500',
      currency: 'THB',
      status: 'requires_payment',
      failure_code: null,
      checkout_url: 'https://checkout.stripe.com/test',
      paid_at: null,
      created_at: new Date(),
    },
  ];
  public webhookEvents = new Set<string>();
  public idempotencyKeys = new Map<
    string,
    { id: string; request_hash: string; response_status: number | null; response_body: unknown }
  >();
  public sessions = new Map<
    string,
    {
      id: string;
      user_id: string;
      token_family_id: string;
      refresh_token_hash: string;
      replaced_by_session_id: string | null;
      expires_at: Date;
      revoked_at: Date | null;
      revoked_reason: string | null;
      role: 'customer' | 'admin';
    }
  >();
  public auditLogs: Array<{ action: string; status: string; metadata: unknown }> = [];

  private txChain: Promise<void> = Promise.resolve();

  constructor() {
    const rotatedOldHash = hashSha256Hex('old-replayed-refresh-token-value');
    const familyId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    this.sessions.set(rotatedOldHash, {
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      user_id: USER_A,
      token_family_id: familyId,
      refresh_token_hash: rotatedOldHash,
      replaced_by_session_id: SESSION_A,
      expires_at: new Date(Date.now() + 86_400_000),
      revoked_at: new Date(Date.now() - 60_000),
      revoked_reason: 'rotated',
      role: 'customer',
    });

    const activeHash = hashSha256Hex('active-refresh-token-value');
    this.sessions.set(activeHash, {
      id: SESSION_A,
      user_id: USER_A,
      token_family_id: familyId,
      refresh_token_hash: activeHash,
      replaced_by_session_id: null,
      expires_at: new Date(Date.now() + 86_400_000),
      revoked_at: null,
      revoked_reason: null,
      role: 'customer',
    });
  }

  public createPool(): Pool {
    const self = this;

    const executeQuery = async <T extends QueryResultRow>(
      sql: string,
      params: unknown[] = []
    ): Promise<QueryResult<T>> => {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized === 'BEGIN' || normalized === 'COMMIT' || normalized === 'ROLLBACK') {
        return { rows: [], rowCount: 0 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('SELECT EXISTS(') && normalized.includes('FROM user_sessions')) {
        const sid = String(params[0]);
        const sub = String(params[1]);
        const active =
          (sid === SESSION_A && sub === USER_A) ||
          (sid === SESSION_B && sub === USER_B) ||
          (sid === SESSION_ADMIN && sub === ADMIN_USER);
        return { rows: [{ active }], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('INSERT INTO audit_logs')) {
        self.auditLogs.push({
          action: String(params[2]),
          status: String(params[5]),
          metadata: JSON.parse(String(params[9] ?? '{}')),
        });
        return { rows: [], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.includes('FROM addresses WHERE id = $1 AND user_id = $2')) {
        const [addrId, userId] = params as [string, string];
        if (addrId === ADDRESS_A && userId === USER_A) {
          return {
            rows: [
              {
                id: ADDRESS_A,
                user_id: USER_A,
                label: 'Home',
                recipient_name: 'Alice',
                phone: '+66811111111',
                line1: '123 Rama 1',
                line2: null,
                subdistrict: 'Pathum Wan',
                district: 'Pathum Wan',
                province: 'Bangkok',
                postal_code: '10330',
                country_code: 'TH',
                is_default: true,
                created_at: new Date(),
                updated_at: new Date(),
              },
            ],
            rowCount: 1,
          } as unknown as QueryResult<T>;
        }
        return { rows: [], rowCount: 0 } as unknown as QueryResult<T>;
      }

      if (normalized.includes('FROM orders WHERE id = $1 AND user_id = $2')) {
        const [orderId, userId] = params as [string, string];
        const found = self.orders.find((o) => o.id === orderId && o.user_id === userId);
        if (!found) {
          return { rows: [], rowCount: 0 } as unknown as QueryResult<T>;
        }
        return {
          rows: [
            {
              ...found,
              coupon_id: null,
              currency: 'THB',
              subtotal_minor: found.total_minor,
              discount_minor: '0',
              shipping_minor: '0',
              tax_minor: '0',
              shipping_address_snapshot: {},
              expires_at: new Date(Date.now() + 600_000),
              paid_at: null,
              cancelled_at: null,
              created_at: new Date(),
              updated_at: new Date(),
            },
          ],
          rowCount: 1,
        } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('UPDATE reviews') && normalized.includes('WHERE id = $1 AND user_id = $2')) {
        const [revId, userId] = params as [string, string];
        if (revId === REVIEW_B && userId === USER_B) {
          return { rows: [{ id: REVIEW_B }], rowCount: 1 } as unknown as QueryResult<T>;
        }
        return { rows: [], rowCount: 0 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('INSERT INTO idempotency_keys')) {
        const [userId, scope, key, reqHash] = params as [string, string, string, string];
        const mapKey = `${userId}:${scope}:${key}`;
        if (!self.idempotencyKeys.has(mapKey)) {
          self.idempotencyKeys.set(mapKey, {
            id: crypto.randomUUID(),
            request_hash: reqHash,
            response_status: null,
            response_body: null,
          });
        }
        return { rows: [], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.includes('FROM idempotency_keys WHERE user_id = $1')) {
        const [userId, scope, key] = params as [string, string, string];
        const entry = self.idempotencyKeys.get(`${userId}:${scope}:${key}`);
        return { rows: entry ? [entry] : [], rowCount: entry ? 1 : 0 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('UPDATE idempotency_keys')) {
        const [id, status, bodyJson] = params as [string, number, string];
        for (const entry of self.idempotencyKeys.values()) {
          if (entry.id === id) {
            entry.response_status = status;
            entry.response_body = JSON.parse(bodyJson);
          }
        }
        return { rows: [], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.includes('FROM carts c INNER JOIN cart_items ci')) {
        return {
          rows: [
            {
              sku_id: SKU_LIMITED,
              product_id: PRODUCT_1,
              product_name: 'Limited Edition Watch',
              sku_code: 'WATCH-01',
              attributes: {},
              price_minor: '50000',
              currency: 'THB',
              stock_qty: self.skuStockQty,
              reserved_qty: 0,
              quantity: 1,
            },
          ],
          rowCount: 1,
        } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('UPDATE product_skus SET stock_qty = stock_qty - $2')) {
        const qty = Number(params[1]);
        if (self.skuStockQty >= qty) {
          self.skuStockQty -= qty;
          return { rows: [], rowCount: 1 } as unknown as QueryResult<T>;
        }
        return { rows: [], rowCount: 0 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('INSERT INTO orders')) {
        const order = {
          id: crypto.randomUUID(),
          order_number: String(params[0]),
          user_id: String(params[1]),
          coupon_id: null,
          status: 'pending_payment',
          currency: 'THB',
          subtotal_minor: String(params[3]),
          discount_minor: String(params[4]),
          shipping_minor: String(params[5]),
          tax_minor: String(params[6]),
          total_minor: String(params[7]),
          shipping_address_snapshot: JSON.parse(String(params[8])),
          expires_at: params[9] as Date,
          paid_at: null,
          cancelled_at: null,
          created_at: new Date(),
          updated_at: new Date(),
        };
        self.orders.push(order);
        return { rows: [order], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('INSERT INTO order_items')) {
        return {
          rows: [
            {
              id: crypto.randomUUID(),
              order_id: params[0],
              sku_id: params[1],
              product_name_snapshot: params[2],
              sku_code_snapshot: params[3],
              unit_price_minor: String(params[4]),
              quantity: params[5],
              line_total_minor: String(params[6]),
            },
          ],
          rowCount: 1,
        } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('DELETE FROM cart_items')) {
        return { rows: [], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.includes('FROM user_sessions s INNER JOIN users u')) {
        const tokenHash = String(params[0]);
        const s = self.sessions.get(tokenHash);
        if (!s) {
          return { rows: [], rowCount: 0 } as unknown as QueryResult<T>;
        }
        return {
          rows: [{ ...s, user_is_active: true, user_deleted_at: null }],
          rowCount: 1,
        } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = COALESCE')) {
        const [familyId, reason] = params as [string, string];
        for (const s of self.sessions.values()) {
          if (s.token_family_id === familyId && s.revoked_at === null) {
            s.revoked_at = new Date();
            s.revoked_reason = reason;
          }
        }
        return { rows: [], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('INSERT INTO webhook_events')) {
        const key = `${params[0]}:${params[1]}`;
        if (self.webhookEvents.has(key)) {
          return { rows: [], rowCount: 0 } as unknown as QueryResult<T>;
        }
        self.webhookEvents.add(key);
        return { rows: [{ id: crypto.randomUUID() }], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.includes('FROM payments WHERE provider = $1 AND provider_payment_intent_id = $2')) {
        const found = self.payments.find(
          (p) => p.provider === params[0] && p.provider_payment_intent_id === params[1]
        );
        return { rows: found ? [found] : [], rowCount: found ? 1 : 0 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('UPDATE payments SET status = \'succeeded\'')) {
        const p = self.payments.find((x) => x.id === params[0]);
        if (p) {
          p.status = 'succeeded';
          p.paid_at = new Date();
        }
        return { rows: [], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('UPDATE orders SET status = \'paid\'')) {
        const o = self.orders.find((x) => x.id === params[0] && x.status === 'pending_payment');
        if (o) o.status = 'paid';
        return { rows: [], rowCount: 1 } as unknown as QueryResult<T>;
      }

      if (normalized.startsWith('UPDATE webhook_events SET status')) {
        return { rows: [], rowCount: 1 } as unknown as QueryResult<T>;
      }

      return { rows: [], rowCount: 0 } as unknown as QueryResult<T>;
    };

    const poolMock = {
      query: (sql: string, params?: unknown[]) => executeQuery(sql, params),
      connect: async (): Promise<PoolClient> => {
        // Serialize transactions sequentially like PostgreSQL row locks in single-row contention
        let releaseLock!: () => void;
        const nextLock = new Promise<void>((resolve) => {
          releaseLock = resolve;
        });
        const prev = self.txChain;
        self.txChain = prev.then(() => nextLock);
        await prev;

        return {
          query: (sql: string, params?: unknown[]) => executeQuery(sql, params),
          release: () => releaseLock(),
        } as unknown as PoolClient;
      },
      on: () => poolMock,
      end: async () => undefined,
    };

    return poolMock as unknown as Pool;
  }
}

async function startTestServer() {
  const harness = new InMemoryPgHarness();
  setPoolForTesting(harness.createPool());

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    harness,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      setPoolForTesting(null);
    },
  };
}

test('Negative Security Suite (All 8 OWASP Attack Scenarios)', async (t) => {
  const { baseUrl, harness, close } = await startTestServer();
  t.after(async () => close());

  const tokenUserA = signAccessToken({
    userId: USER_A,
    sessionId: SESSION_A,
    role: 'customer',
  }).token;

  await t.test('1. Price / Discount / Qty Tampering is blocked', async () => {
    const tamperedCart = await fetch(`${baseUrl}/api/v1/cart/items`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
      },
      body: JSON.stringify({ skuId: SKU_LIMITED, quantity: 1, priceMinor: 0 }),
    });
    assert.equal(tamperedCart.status, 400);

    const negativeQty = await fetch(`${baseUrl}/api/v1/cart/items`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
      },
      body: JSON.stringify({ skuId: SKU_LIMITED, quantity: -3 }),
    });
    assert.equal(negativeQty.status, 400);

    const tamperedCheckout = await fetch(`${baseUrl}/api/v1/orders/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
        'Idempotency-Key': 'idem-tamper-001',
      },
      body: JSON.stringify({ addressId: ADDRESS_A, totalMinor: 1 }),
    });
    assert.equal(tamperedCheckout.status, 400);
  });

  await t.test('2. IDOR / BOLA across addresses, orders, payments, reviews returns 404', async () => {
    const addrRes = await fetch(`${baseUrl}/api/v1/addresses/${ADDRESS_B}`, {
      headers: { Authorization: `Bearer ${tokenUserA}` },
    });
    assert.equal(addrRes.status, 404);

    const orderRes = await fetch(`${baseUrl}/api/v1/orders/${ORDER_B}`, {
      headers: { Authorization: `Bearer ${tokenUserA}` },
    });
    assert.equal(orderRes.status, 404);

    const cancelRes = await fetch(`${baseUrl}/api/v1/orders/${ORDER_B}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(cancelRes.status, 404);

    const payStatusRes = await fetch(`${baseUrl}/api/v1/payments/orders/${ORDER_B}/status`, {
      headers: { Authorization: `Bearer ${tokenUserA}` },
    });
    assert.equal(payStatusRes.status, 404);

    const revRes = await fetch(`${baseUrl}/api/v1/reviews/${REVIEW_B}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
      },
      body: JSON.stringify({ title: 'Hacked review' }),
    });
    assert.equal(revRes.status, 404);
  });

  await t.test('3. RBAC & Mass Assignment blocked (400 on extra role field, 403 on admin routes)', async () => {
    const massAssignProfile = await fetch(`${baseUrl}/api/v1/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
      },
      body: JSON.stringify({ fullName: 'Attacker', role: 'admin' }),
    });
    assert.equal(massAssignProfile.status, 400);

    const adminAudit = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${tokenUserA}` },
    });
    assert.equal(adminAudit.status, 403);

    const adminStock = await fetch(`${baseUrl}/api/v1/admin/skus/${SKU_LIMITED}/stock`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUserA}`,
      },
      body: JSON.stringify({ stockQty: 999, reason: 'unauthorized' }),
    });
    assert.equal(adminStock.status, 403);
  });

  await t.test('4. Race Condition / Overselling: 10 concurrent checkouts with stock=1 => 1 success, 9 fail', async () => {
    harness.skuStockQty = 1;
    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        fetch(`${baseUrl}/api/v1/orders/checkout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenUserA}`,
            'Idempotency-Key': `race-test-key-${idx}-0001`,
          },
          body: JSON.stringify({ addressId: ADDRESS_A }),
        })
      )
    );

    const statuses = responses.map((r) => r.status);
    const createdCount = statuses.filter((s) => s === 201).length;
    const conflictCount = statuses.filter((s) => s === 409).length;

    assert.equal(createdCount, 1);
    assert.equal(conflictCount, 9);
    assert.equal(harness.skuStockQty, 0);
  });

  await t.test('5. SQL Injection & Input Fuzzing rejected cleanly without SQL leaks', async () => {
    const sqliSort = await fetch(
      `${baseUrl}/api/v1/products?sortBy=${encodeURIComponent('newest; DROP TABLE users;--')}`
    );
    assert.equal(sqliSort.status, 400);

    const sqliCat = await fetch(
      `${baseUrl}/api/v1/products?categorySlug=${encodeURIComponent("' OR '1'='1")}`
    );
    assert.equal(sqliCat.status, 400);

    const badUuid = await fetch(`${baseUrl}/api/v1/orders/1-OR-1=1`, {
      headers: { Authorization: `Bearer ${tokenUserA}` },
    });
    assert.equal(badUuid.status, 400);
    const bodyText = await badUuid.text();
    assert.equal(bodyText.includes('SELECT'), false);

    const sqliLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: "' OR 1=1 --", password: 'x' }),
    });
    assert.equal(sqliLogin.status, 400);
  });

  await t.test('6. Auth Abuse: Expired JWT, Rate Limit, and Refresh Token Reuse Detection', async () => {
    const expiredToken = jwt.sign(
      { sid: SESSION_A, role: 'customer' },
      process.env.JWT_ACCESS_SECRET!,
      {
        algorithm: 'HS256',
        subject: USER_A,
        issuer: process.env.JWT_ISSUER,
        audience: process.env.JWT_AUDIENCE,
        expiresIn: -10,
      }
    );

    const expiredRes = await fetch(`${baseUrl}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(expiredRes.status, 401);
    const expiredJson = (await expiredRes.json()) as { error: { code: string } };
    assert.equal(expiredJson.error.code, 'AUTH_TOKEN_EXPIRED');

    // Refresh Token Reuse Detection: replay old rotated token => revokes entire family
    const reuseRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: 'old-replayed-refresh-token-value' }),
    });
    assert.equal(reuseRes.status, 401);
    const reuseJson = (await reuseRes.json()) as { error: { code: string } };
    assert.equal(reuseJson.error.code, 'AUTH_TOKEN_REUSE_DETECTED');

    // Verify the active session in the same family was immediately revoked
    const activeSession = harness.sessions.get(hashSha256Hex('active-refresh-token-value'));
    assert.ok(activeSession?.revoked_at instanceof Date);
    assert.equal(activeSession?.revoked_reason, 'reuse_detected');

    // Rate Limit check on /auth/login (limit 10 / 15m)
    let rateLimitedSeen = false;
    for (let i = 0; i < 12; i++) {
      const r = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'not-an-email', password: 'x' }),
      });
      if (r.status === 429) {
        rateLimitedSeen = true;
        break;
      }
    }
    assert.equal(rateLimitedSeen, true);
  });

  await t.test('7. Payment Webhook Forgery rejected & Replay Deduplicated', async () => {
    const rawEvent = JSON.stringify({
      id: 'evt_test_001',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: INTENT_1,
          amount_received: 53500,
          currency: 'thb',
        },
      },
    });

    // Forged signature must fail 401
    const forgedRes = await fetch(`${baseUrl}/api/v1/webhooks/stripe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': 't=1700000000,v1=' + '0'.repeat(64),
      },
      body: rawEvent,
    });
    assert.equal(forgedRes.status, 401);

    // Valid HMAC signature => processes once
    const validSig = signStripeWebhookPayload(rawEvent, process.env.STRIPE_WEBHOOK_SECRET!);
    const firstRes = await fetch(`${baseUrl}/api/v1/webhooks/stripe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': validSig,
      },
      body: rawEvent,
    });
    assert.equal(firstRes.status, 200);
    const firstBody = (await firstRes.json()) as { data: { deduplicated: boolean } };
    assert.equal(firstBody.data.deduplicated, false);
    assert.equal(harness.orders.find((o) => o.id === ORDER_B)?.status, 'paid');

    // Replay same event => deduplicated=true
    const replayRes = await fetch(`${baseUrl}/api/v1/webhooks/stripe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': validSig,
      },
      body: rawEvent,
    });
    assert.equal(replayRes.status, 200);
    const replayBody = (await replayRes.json()) as { data: { deduplicated: boolean } };
    assert.equal(replayBody.data.deduplicated, true);
  });

  await t.test('8. Malicious File Upload (HTML/JS disguised as .jpg) caught by Magic Bytes', async () => {
    const evilForm = new FormData();
    evilForm.append('purpose', 'review');
    evilForm.append(
      'file',
      new Blob(['<script>alert("xss")</script>'], { type: 'image/jpeg' }),
      '../../evil.jpg'
    );

    const evilRes = await fetch(`${baseUrl}/api/v1/uploads/images`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenUserA}` },
      body: evilForm,
    });
    assert.equal(evilRes.status, 400);

    // Valid JPEG magic bytes (FF D8 FF E0 + 12+ bytes) succeeds with UUID key
    const validJpegBytes = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00,
    ]);
    const validForm = new FormData();
    validForm.append('purpose', 'review');
    validForm.append(
      'file',
      new Blob([validJpegBytes], { type: 'image/jpeg' }),
      '../../traversal-attempt.jpg'
    );

    const okRes = await fetch(`${baseUrl}/api/v1/uploads/images`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenUserA}` },
      body: validForm,
    });
    assert.equal(okRes.status, 201);
    const okJson = (await okRes.json()) as { data: { imageKey: string } };
    assert.match(okJson.data.imageKey, /^review\/11111111-1111-4111-8111-111111111111\/[0-9a-f-]+\.jpg$/);
    assert.equal(okJson.data.imageKey.includes('traversal'), false);
  });
});
