import type { PoolClient } from 'pg';
import { query } from '../../db/pool.js';
import type { UserRole } from '../../utils/jwt.js';

export interface UserProfileRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  is_verified: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface UserAuthCredentialsRow {
  id: string;
  password_hash: string;
  role: UserRole;
}

export async function findProfileById(userId: string): Promise<UserProfileRow | null> {
  const res = await query<UserProfileRow>(
    `SELECT id, email, full_name, phone, role, is_verified, created_at, updated_at
     FROM users
     WHERE id = $1
       AND deleted_at IS NULL
     LIMIT 1`,
    [userId]
  );
  return res.rows[0] ?? null;
}

export async function updateOwnProfile(
  userId: string,
  input: { fullName?: string; phone?: string | null }
): Promise<UserProfileRow | null> {
  // Explicit allowlist of columns to prevent Mass Assignment
  const sets: string[] = [];
  const params: unknown[] = [userId];

  if (input.fullName !== undefined) {
    params.push(input.fullName);
    sets.push(`full_name = $${params.length}`);
  }
  if (input.phone !== undefined) {
    params.push(input.phone);
    sets.push(`phone = $${params.length}`);
  }

  if (sets.length === 0) {
    return findProfileById(userId);
  }

  const res = await query<UserProfileRow>(
    `UPDATE users
     SET ${sets.join(', ')}
     WHERE id = $1
       AND deleted_at IS NULL
     RETURNING id, email, full_name, phone, role, is_verified, created_at, updated_at`,
    params
  );
  return res.rows[0] ?? null;
}

export async function findCredentialsForUpdate(
  client: PoolClient,
  userId: string
): Promise<UserAuthCredentialsRow | null> {
  const res = await client.query<UserAuthCredentialsRow>(
    `SELECT id, password_hash, role
     FROM users
     WHERE id = $1
       AND deleted_at IS NULL
       AND is_active = TRUE
     LIMIT 1
     FOR UPDATE`,
    [userId]
  );
  return res.rows[0] ?? null;
}

export async function anonymizeUserForDeletion(
  client: PoolClient,
  userId: string
): Promise<void> {
  // Remove personal data while preserving immutable accounting/order foreign key integrity
  await client.query(`DELETE FROM addresses WHERE user_id = $1`, [userId]);
  await client.query(`DELETE FROM carts WHERE user_id = $1`, [userId]);
  await client.query(`DELETE FROM otp_verifications WHERE user_id = $1`, [userId]);

  await client.query(
    `UPDATE user_sessions
     SET revoked_at = COALESCE(revoked_at, NOW()),
         revoked_reason = COALESCE(revoked_reason, 'account_deleted')
     WHERE user_id = $1`,
    [userId]
  );

  await client.query(
    `UPDATE users
     SET email = 'deleted-' || id::text || '@anonymized.local',
         password_hash = '!DELETED!',
         full_name = 'Deleted User',
         phone = NULL,
         is_active = FALSE,
         is_verified = FALSE,
         deleted_at = NOW()
     WHERE id = $1`,
    [userId]
  );
}

export async function updateUserRoleByAdmin(
  client: PoolClient,
  targetUserId: string,
  newRole: UserRole
): Promise<{ id: string; previousRole: UserRole; newRole: UserRole } | null> {
  const existing = await client.query<{ id: string; role: UserRole }>(
    `SELECT id, role
     FROM users
     WHERE id = $1
       AND deleted_at IS NULL
     LIMIT 1
     FOR UPDATE`,
    [targetUserId]
  );

  const current = existing.rows[0];
  if (!current) {
    return null;
  }

  await client.query(
    `UPDATE users
     SET role = $2
     WHERE id = $1`,
    [targetUserId, newRole]
  );

  return {
    id: current.id,
    previousRole: current.role,
    newRole,
  };
}
