import { getEnv } from '../../config/env.js';
import { withTransaction } from '../../db/pool.js';
import type { UserRole } from '../../utils/jwt.js';
import { recordAuditLog } from '../audit/audit.service.js';
import * as consentsRepo from './consents.repository.js';
import type { UpdateConsentInput } from './consents.schema.js';

export interface ConsentDto {
  id: string;
  consentType: string;
  policyVersion: string;
  granted: boolean;
  grantedAt: string | null;
  revokedAt: string | null;
  recordedAt: string;
}

function toDto(row: consentsRepo.ConsentRow): ConsentDto {
  return {
    id: row.id,
    consentType: row.consent_type,
    policyVersion: row.policy_version,
    granted: row.granted,
    grantedAt: row.granted_at ? row.granted_at.toISOString() : null,
    revokedAt: row.revoked_at ? row.revoked_at.toISOString() : null,
    recordedAt: row.created_at.toISOString(),
  };
}

export async function listUserConsents(userId: string): Promise<ConsentDto[]> {
  const rows = await consentsRepo.findLatestConsentsByUser(userId);
  return rows.map(toDto);
}

export async function updateUserConsent(
  actor: { userId: string; role: UserRole },
  input: UpdateConsentInput,
  ctx: { ipAddress: string | null; userAgent: string | null; requestId: string | null }
): Promise<ConsentDto> {
  const env = getEnv();
  const policyVersion =
    input.consentType === 'terms_of_service'
      ? env.CURRENT_TOS_VERSION
      : env.CURRENT_PRIVACY_POLICY_VERSION;

  const row = await withTransaction(async (client) => {
    const inserted = await consentsRepo.insertConsentRecord(client, {
      userId: actor.userId,
      consentType: input.consentType,
      policyVersion,
      granted: input.granted,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    await recordAuditLog(
      {
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: 'CONSENT_UPDATED',
        targetType: 'user_consent',
        targetId: inserted.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          consentType: input.consentType,
          granted: input.granted,
          policyVersion,
        },
      },
      client
    );

    return inserted;
  });

  return toDto(row);
}
