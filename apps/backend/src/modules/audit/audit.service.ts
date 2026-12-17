import type { PoolClient } from 'pg';
import { query } from '../../db/pool.js';
import { getLogger } from '../../utils/logger.js';

export type AuditAction =
  | 'USER_REGISTERED'
  | 'EMAIL_VERIFIED'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'ACCOUNT_LOCKED'
  | 'TOKEN_REFRESH_REUSE_DETECTED'
  | 'LOGOUT'
  | 'LOGOUT_ALL'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_RESET_COMPLETED'
  | 'PASSWORD_CHANGED'
  | 'ROLE_CHANGED'
  | 'CONSENT_UPDATED'
  | 'ACCOUNT_DELETED'
  | 'PRODUCT_CREATED'
  | 'PRODUCT_UPDATED'
  | 'SKU_CREATED'
  | 'SKU_STOCK_ADJUSTED'
  | 'COUPON_CREATED'
  | 'COUPON_UPDATED'
  | 'REVIEW_CREATED'
  | 'REVIEW_UPDATED'
  | 'REVIEW_DELETED'
  | 'FILE_UPLOADED'
  | 'FILE_UPLOAD_REJECTED'
  | 'ORDER_CREATED'
  | 'ORDER_CANCELLED'
  | 'ORDER_STATUS_CHANGED'
  | 'PAYMENT_INTENT_CREATED'
  | 'PAYMENT_SUCCEEDED'
  | 'PAYMENT_FAILED'
  | 'WEBHOOK_SIGNATURE_INVALID'
  | 'WEBHOOK_REPLAY_IGNORED';

export interface AuditEventInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: AuditAction;
  targetType?: string | null;
  targetId?: string | null;
  status: 'success' | 'failure';
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function recordAuditLog(
  event: AuditEventInput,
  client?: PoolClient
): Promise<void> {
  const safeRequestId =
    event.requestId && UUID_PATTERN.test(event.requestId) ? event.requestId : null;

  const sql = `
    INSERT INTO audit_logs (
      actor_user_id,
      actor_role,
      action,
      target_type,
      target_id,
      status,
      ip_address,
      user_agent,
      request_id,
      metadata
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
  `;

  const params = [
    event.actorUserId ?? null,
    event.actorRole ?? null,
    event.action,
    event.targetType ?? null,
    event.targetId ?? null,
    event.status,
    event.ipAddress ?? null,
    event.userAgent ? event.userAgent.slice(0, 500) : null,
    safeRequestId,
    JSON.stringify(event.metadata ?? {}),
  ];

  try {
    if (client) {
      await client.query(sql, params);
    } else {
      await query(sql, params);
    }
  } catch (err) {
    // Audit logging must not leak raw SQL errors to callers; log internally
    getLogger().error({ err, action: event.action }, 'Failed to write audit log');
  }
}
