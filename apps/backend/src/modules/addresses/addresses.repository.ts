import type { PoolClient } from 'pg';
import { query } from '../../db/pool.js';
import type { CreateAddressInput, UpdateAddressInput } from './addresses.schema.js';

export interface AddressRow {
  id: string;
  user_id: string;
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  subdistrict: string;
  district: string;
  province: string;
  postal_code: string;
  country_code: string;
  is_default: boolean;
  created_at: Date;
  updated_at: Date;
}

const SELECT_COLUMNS = `
  id, user_id, label, recipient_name, phone, line1, line2,
  subdistrict, district, province, postal_code, country_code,
  is_default, created_at, updated_at
`;

export async function listByUser(userId: string): Promise<AddressRow[]> {
  const res = await query<AddressRow>(
    `SELECT ${SELECT_COLUMNS}
     FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, created_at DESC`,
    [userId]
  );
  return res.rows;
}

export async function findByIdAndUser(
  addressId: string,
  userId: string,
  client?: PoolClient
): Promise<AddressRow | null> {
  const sql = `
    SELECT ${SELECT_COLUMNS}
    FROM addresses
    WHERE id = $1
      AND user_id = $2
    LIMIT 1
  `;
  const res = client
    ? await client.query<AddressRow>(sql, [addressId, userId])
    : await query<AddressRow>(sql, [addressId, userId]);
  return res.rows[0] ?? null;
}

export async function clearDefaultForUser(client: PoolClient, userId: string): Promise<void> {
  await client.query(
    `UPDATE addresses
     SET is_default = FALSE
     WHERE user_id = $1
       AND is_default = TRUE`,
    [userId]
  );
}

export async function insertAddress(
  client: PoolClient,
  userId: string,
  input: CreateAddressInput
): Promise<AddressRow> {
  const res = await client.query<AddressRow>(
    `INSERT INTO addresses (
       user_id, label, recipient_name, phone, line1, line2,
       subdistrict, district, province, postal_code, country_code, is_default
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING ${SELECT_COLUMNS}`,
    [
      userId,
      input.label,
      input.recipientName,
      input.phone,
      input.line1,
      input.line2 ?? null,
      input.subdistrict,
      input.district,
      input.province,
      input.postalCode,
      input.countryCode,
      input.isDefault,
    ]
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error('Failed to create address');
  }
  return row;
}

const COLUMN_MAP: Record<keyof UpdateAddressInput, string> = {
  label: 'label',
  recipientName: 'recipient_name',
  phone: 'phone',
  line1: 'line1',
  line2: 'line2',
  subdistrict: 'subdistrict',
  district: 'district',
  province: 'province',
  postalCode: 'postal_code',
  countryCode: 'country_code',
  isDefault: 'is_default',
};

export async function updateByIdAndUser(
  client: PoolClient,
  addressId: string,
  userId: string,
  input: UpdateAddressInput
): Promise<AddressRow | null> {
  const sets: string[] = [];
  const params: unknown[] = [addressId, userId];

  for (const [key, column] of Object.entries(COLUMN_MAP) as Array<
    [keyof UpdateAddressInput, string]
  >) {
    const value = input[key];
    if (value !== undefined) {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    }
  }

  if (sets.length === 0) {
    return findByIdAndUser(addressId, userId, client);
  }

  const res = await client.query<AddressRow>(
    `UPDATE addresses
     SET ${sets.join(', ')}
     WHERE id = $1
       AND user_id = $2
     RETURNING ${SELECT_COLUMNS}`,
    params
  );

  return res.rows[0] ?? null;
}

export async function deleteByIdAndUser(
  addressId: string,
  userId: string
): Promise<boolean> {
  const res = await query(
    `DELETE FROM addresses
     WHERE id = $1
       AND user_id = $2`,
    [addressId, userId]
  );
  return (res.rowCount ?? 0) > 0;
}
