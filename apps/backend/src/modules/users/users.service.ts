import { withTransaction } from '../../db/pool.js';
import { hashPassword, verifyPassword } from '../../utils/crypto.js';
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
import type { UserRole } from '../../utils/jwt.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { revokeAllUserSessions, updateUserPassword } from '../auth/auth.repository.js';
import * as usersRepo from './users.repository.js';
import type {
  AdminUpdateRoleInput,
  ChangePasswordInput,
  DeleteAccountInput,
  UpdateProfileInput,
} from './users.schema.js';

export interface UserProfileDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

function toDto(row: usersRepo.UserProfileRow): UserProfileDto {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone,
    role: row.role,
    isVerified: row.is_verified,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function getOwnProfile(userId: string): Promise<UserProfileDto> {
  const row = await usersRepo.findProfileById(userId);
  if (!row) {
    throw new NotFoundError('User profile not found');
  }
  return toDto(row);
}

export async function updateOwnProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<UserProfileDto> {
  const patch: { fullName?: string; phone?: string | null } = {};
  if (input.fullName !== undefined) {
    patch.fullName = input.fullName;
  }
  if (input.phone !== undefined) {
    patch.phone = input.phone;
  }

  const row = await usersRepo.updateOwnProfile(userId, patch);
  if (!row) {
    throw new NotFoundError('User profile not found');
  }
  return toDto(row);
}

export async function changeOwnPassword(
  actor: { userId: string; role: UserRole },
  input: ChangePasswordInput,
  ctx: { ipAddress: string | null; userAgent: string | null; requestId: string | null }
): Promise<void> {
  const newPasswordHash = await hashPassword(input.newPassword);

  await withTransaction(async (client) => {
    const creds = await usersRepo.findCredentialsForUpdate(client, actor.userId);
    if (!creds) {
      throw new NotFoundError('User account not found');
    }

    const valid = await verifyPassword(creds.password_hash, input.currentPassword);
    if (!valid) {
      throw new UnauthorizedError('AUTH_INVALID_CREDENTIALS', 'Current password is incorrect');
    }

    await updateUserPassword(client, actor.userId, newPasswordHash);
    await revokeAllUserSessions(actor.userId, 'password_changed', client);

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'PASSWORD_CHANGED',
        targetType: 'user',
        targetId: actor.userId,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
      client
    );
  });
}

export async function deleteOwnAccount(
  actor: { userId: string; role: UserRole },
  input: DeleteAccountInput,
  ctx: { ipAddress: string | null; userAgent: string | null; requestId: string | null }
): Promise<void> {
  await withTransaction(async (client) => {
    const creds = await usersRepo.findCredentialsForUpdate(client, actor.userId);
    if (!creds) {
      throw new NotFoundError('User account not found');
    }

    // Mandatory re-authentication before irreversible PDPA deletion/anonymization
    const passwordMatches = await verifyPassword(creds.password_hash, input.password);
    if (!passwordMatches) {
      throw new UnauthorizedError('AUTH_INVALID_CREDENTIALS', 'Re-authentication password is incorrect');
    }

    await usersRepo.anonymizeUserForDeletion(client, actor.userId);

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'ACCOUNT_DELETED',
        targetType: 'user',
        targetId: actor.userId,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          reasonProvided: Boolean(input.reason),
        },
      },
      client
    );
  });
}

export async function updateRoleAsAdmin(
  actor: { userId: string; role: UserRole },
  targetUserId: string,
  input: AdminUpdateRoleInput,
  ctx: { ipAddress: string | null; userAgent: string | null; requestId: string | null }
): Promise<{ userId: string; previousRole: UserRole; newRole: UserRole }> {
  if (actor.userId === targetUserId) {
    throw new ForbiddenError('FORBIDDEN', 'Administrators cannot modify their own role');
  }

  return withTransaction(async (client) => {
    const updated = await usersRepo.updateUserRoleByAdmin(client, targetUserId, input.role);
    if (!updated) {
      throw new NotFoundError('Target user not found');
    }

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'ROLE_CHANGED',
        targetType: 'user',
        targetId: targetUserId,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          previousRole: updated.previousRole,
          newRole: updated.newRole,
        },
      },
      client
    );

    return {
      userId: updated.id,
      previousRole: updated.previousRole,
      newRole: updated.newRole,
    };
  });
}
