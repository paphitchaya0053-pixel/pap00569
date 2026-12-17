import type { PoolClient } from 'pg';
import { query } from '../../db/pool.js';
import type { ConsentType } from './consents.schema.js';

export interface ConsentRow {
  id: string;
  consent_type: ConsentType;
  policy_version: string;
  granted: boolean;
  granted_at: Date | null;
  revoked_at: Date | null;
  created_at: Date;
}

export async function insertConsentRecord(
  client: PoolClient,
  input: {
    userId: string;
    consentType: ConsentType;
    policyVersion: string;
    granted: boolean;
    ipAddress: string | null;
    userAgent: string | null;
  }
): Promise<ConsentRow> {
  const res = await client.query<ConsentRow>(
    `INSERT INTO user_consents (
       user_id, consent_type, policy_version, granted,
       ip_address, user_agent, granted_at, revoked_at
     ) VALUES (
       $1, $2, $3, $4, $5, $6,
       CASE WHEN $4 = TRUE THEN NOW() ELSE NULL END,
       CASE WHEN $4 = FALSE THEN NOW() ELSE NULL END
     )
     RETURNING id, consent_type, policy_version, granted, granted_at, revoked_at, created_at`,
    [
      input.userId,
      input.consentType,
      input.policyVersion,
      input.granted,
      input.ipAddress,
      input.userAgent ? input.userAgent.slice(0, 500) : null,
    ]
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error('Failed to insert consent record');
  }
  return row;
}

export async function findLatestConsentsByUser(userId: string): Promise<ConsentRow[]> {
  const res = await query<ConsentRow>(
    `SELECT DISTINCT ON (consent_type)
       id, consent_type, policy_version, granted, granted_at, revoked_at, created_at
     FROM user_consents
     WHERE user_id = $1
     ORDER BY consent_type, created_at DESC`,
    [userId]
  );
  return res.rows;
}
