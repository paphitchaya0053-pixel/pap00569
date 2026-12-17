import * as Crypto from 'expo-crypto';

export function generateIdempotencyKey(): string {
  return Crypto.randomUUID();
}
