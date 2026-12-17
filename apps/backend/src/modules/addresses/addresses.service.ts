import { withTransaction } from '../../db/pool.js';
import { NotFoundError } from '../../utils/errors.js';
import * as addressesRepo from './addresses.repository.js';
import type { CreateAddressInput, UpdateAddressInput } from './addresses.schema.js';

export interface AddressDto {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  subdistrict: string;
  district: string;
  province: string;
  postalCode: string;
  countryCode: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

function toDto(row: addressesRepo.AddressRow): AddressDto {
  return {
    id: row.id,
    label: row.label,
    recipientName: row.recipient_name,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    subdistrict: row.subdistrict,
    district: row.district,
    province: row.province,
    postalCode: row.postal_code,
    countryCode: row.country_code,
    isDefault: row.is_default,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function listAddresses(userId: string): Promise<AddressDto[]> {
  const rows = await addressesRepo.listByUser(userId);
  return rows.map(toDto);
}

export async function getAddress(userId: string, addressId: string): Promise<AddressDto> {
  const row = await addressesRepo.findByIdAndUser(addressId, userId);
  if (!row) {
    // Returns 404 even if owned by another user to avoid leaking resource existence (anti-IDOR)
    throw new NotFoundError('Address not found');
  }
  return toDto(row);
}

export async function createAddress(
  userId: string,
  input: CreateAddressInput
): Promise<AddressDto> {
  const row = await withTransaction(async (client) => {
    if (input.isDefault) {
      await addressesRepo.clearDefaultForUser(client, userId);
    }
    return addressesRepo.insertAddress(client, userId, input);
  });
  return toDto(row);
}

export async function updateAddress(
  userId: string,
  addressId: string,
  input: UpdateAddressInput
): Promise<AddressDto> {
  const row = await withTransaction(async (client) => {
    const existing = await addressesRepo.findByIdAndUser(addressId, userId, client);
    if (!existing) {
      throw new NotFoundError('Address not found');
    }

    if (input.isDefault === true) {
      await addressesRepo.clearDefaultForUser(client, userId);
    }

    const updated = await addressesRepo.updateByIdAndUser(client, addressId, userId, input);
    if (!updated) {
      throw new NotFoundError('Address not found');
    }
    return updated;
  });

  return toDto(row);
}

export async function deleteAddress(userId: string, addressId: string): Promise<void> {
  const deleted = await addressesRepo.deleteByIdAndUser(addressId, userId);
  if (!deleted) {
    throw new NotFoundError('Address not found');
  }
}
