import type { PoolClient } from 'pg';
import { query } from '../../db/pool.js';
import type { UserRole } from '../../utils/jwt.js';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  is_verified: boolean;
  is_active: boolean;
  failed_login_attempts: number;
  locked_until: Date | null;
  deleted_at: Date | null;
}

export interface SessionRow {
  id: string;
  user_id: string;
  token_family_id: string;
  refresh_token_hash: string;
  replaced_by_session_id: string | null;
  expires_at: Date;
  revoked_at: Date | null;
  revoked_reason: string | null;
  role: UserRole;
  user_is_active: boolean;
  user_deleted_at: Date | null;
}

export interface OtpRow {
  id: string;
  user_id: string;
  code_hash: string;
  attempts: number;
  max_attempts: number;
  expires_at: Date;
  consumed_at: Date | null;
}

export async function findActiveUserByEmail(
  email: string,
  client?: PoolClient
): Promise<UserRow | null> {
  const sql = `
    SELECT id, email, password_hash, full_name, phone, role,
           is_verified, is_active, failed_login_attempts, locked_until, deleted_at
    FROM users
    WHERE LOWER(email) = LOWER($1)
      AND deleted_at IS NULL
    LIMIT 1
  `;
  const res = client
    ? await client.query<UserRow>(sql, [email])
    : await query<UserRow>(sql, [email]);
  return res.rows[0] ?? null;
}

export async function insertCustomerUser(
  client: PoolClient,
  input: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone: string | null;
  }
): Promise<{ id: string; email: string; full_name: string; role: UserRole }> {
  const res = await client.query<{
    id: string;
    email: string;
    full_name: string;
    role: UserRole;
  }>(
    `INSERT INTO users (email, password_hash, full_name, phone, role)
     VALUES ($1, $2, $3, $4, 'customer')
     RETURNING id, email, full_name, role`,
    [input.email, input.passwordHash, input.fullName, input.phone]
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error('Failed to insert user');
  }
  return row;
}

export async function insertOtpVerification(
  client: PoolClient,
  input: {
    userId: string;
    purpose: 'email_verify' | 'password_reset';
    codeHash: string;
    expiresAt: Date;
  }
): Promise<void> {
  // Invalidate previous unconsumed OTPs for the same user + purpose
  await client.query(
    `UPDATE otp_verifications
     SET consumed_at = NOW()
     WHERE user_id = $1
       AND purpose = $2
       AND consumed_at IS NULL`,
    [input.userId, input.purpose]
  );

  await client.query(
    `INSERT INTO otp_verifications (user_id, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [input.userId, input.purpose, input.codeHash, input.expiresAt]
  );
}

export async function findLatestActiveOtp(
  client: PoolClient,
  userId: string,
  purpose: 'email_verify' | 'password_reset'
): Promise<OtpRow | null> {
  const res = await client.query<OtpRow>(
    `SELECT id, user_id, code_hash, attempts, max_attempts, expires_at, consumed_at
     FROM otp_verifications
     WHERE user_id = $1
       AND purpose = $2
       AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [userId, purpose]
  );
  return res.rows[0] ?? null;
}

export async function incrementOtpAttempts(client: PoolClient, otpId: string): Promise<void> {
  await client.query(
    `UPDATE otp_verifications
     SET attempts = attempts + 1
     WHERE id = $1`,
    [otpId]
  );
}

export async function consumeOtp(client: PoolClient, otpId: string): Promise<void> {
  await client.query(
    `UPDATE otp_verifications
     SET consumed_at = NOW()
     WHERE id = $1`,
    [otpId]
  );
}

export async function markUserVerified(client: PoolClient, userId: string): Promise<void> {
  await client.query(
    `UPDATE users
     SET is_verified = TRUE
     WHERE id = $1`,
    [userId]
  );
}

export async function recordFailedLoginAttempt(
  userId: string,
  newAttemptCount: number,
  lockedUntil: Date | null
): Promise<void> {
  await query(
    `UPDATE users
     SET failed_login_attempts = $2,
         locked_until = $3
     WHERE id = $1`,
    [userId, newAttemptCount, lockedUntil]
  );
}

export async function resetLoginFailuresAndCreateSession(
  client: PoolClient,
  input: {
    userId: string;
    tokenFamilyId: string;
    refreshTokenHash: string;
    deviceName: string | null;
    ipAddress: string | null;
    userAgent: string | null;
    expiresAt: Date;
  }
): Promise<string> {
  await client.query(
    `UPDATE users
     SET failed_login_attempts = 0,
         locked_until = NULL,
         last_login_at = NOW()
     WHERE id = $1`,
    [input.userId]
  );

  const res = await client.query<{ id: string }>(
    `INSERT INTO user_sessions (
       user_id, token_family_id, refresh_token_hash,
       device_name, ip_address, user_agent, expires_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      input.userId,
      input.tokenFamilyId,
      input.refreshTokenHash,
      input.deviceName,
      input.ipAddress,
      input.userAgent,
      input.expiresAt,
    ]
  );

  const session = res.rows[0];
  if (!session) {
    throw new Error('Failed to create session');
  }
  return session.id;
}

export async function findSessionByTokenHashForUpdate(
  client: PoolClient,
  refreshTokenHash: string
): Promise<SessionRow | null> {
  const res = await client.query<SessionRow>(
    `SELECT s.id, s.user_id, s.token_family_id, s.refresh_token_hash,
            s.replaced_by_session_id, s.expires_at, s.revoked_at, s.revoked_reason,
            u.role, u.is_active AS user_is_active, u.deleted_at AS user_deleted_at
     FROM user_sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.refresh_token_hash = $1
     LIMIT 1
     FOR UPDATE OF s`,
    [refreshTokenHash]
  );
  return res.rows[0] ?? null;
}

export async function revokeTokenFamily(
  client: PoolClient,
  tokenFamilyId: string,
  reason: string
): Promise<void> {
  await client.query(
    `UPDATE user_sessions
     SET revoked_at = COALESCE(revoked_at, NOW()),
         revoked_reason = COALESCE(revoked_reason, $2)
     WHERE token_family_id = $1
       AND revoked_at IS NULL`,
    [tokenFamilyId, reason]
  );
}

export async function rotateSession(
  client: PoolClient,
  input: {
    oldSessionId: string;
    userId: string;
    tokenFamilyId: string;
    newRefreshTokenHash: string;
    ipAddress: string | null;
    userAgent: string | null;
    expiresAt: Date;
  }
): Promise<string> {
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO user_sessions (
       user_id, token_family_id, refresh_token_hash,
       ip_address, user_agent, expires_at
     ) VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      input.userId,
      input.tokenFamilyId,
      input.newRefreshTokenHash,
      input.ipAddress,
      input.userAgent,
      input.expiresAt,
    ]
  );

  const newSessionId = inserted.rows[0]?.id;
  if (!newSessionId) {
    throw new Error('Failed to insert rotated session');
  }

  await client.query(
    `UPDATE user_sessions
     SET revoked_at = NOW(),
         revoked_reason = 'rotated',
         replaced_by_session_id = $2,
         last_used_at = NOW()
     WHERE id = $1`,
    [input.oldSessionId, newSessionId]
  );

  return newSessionId;
}

export async function revokeSessionById(
  sessionId: string,
  userId: string,
  reason: string
): Promise<void> {
  await query(
    `UPDATE user_sessions
     SET revoked_at = NOW(),
         revoked_reason = $3
     WHERE id = $1
       AND user_id = $2
       AND revoked_at IS NULL`,
    [sessionId, userId, reason]
  );
}

export async function revokeAllUserSessions(
  userId: string,
  reason: string,
  client?: PoolClient
): Promise<void> {
  const sql = `
    UPDATE user_sessions
    SET revoked_at = NOW(),
        revoked_reason = $2
    WHERE user_id = $1
      AND revoked_at IS NULL
  `;
  if (client) {
    await client.query(sql, [userId, reason]);
  } else {
    await query(sql, [userId, reason]);
  }
}

export async function updateUserPassword(
  client: PoolClient,
  userId: string,
  newPasswordHash: string
): Promise<void> {
  await client.query(
    `UPDATE users
     SET password_hash = $2,
         password_changed_at = NOW(),
         failed_login_attempts = 0,
         locked_until = NULL
     WHERE id = $1`,
    [userId, newPasswordHash]
  );
}
