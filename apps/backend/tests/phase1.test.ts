import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import test from 'node:test';
import pino from 'pino';
import { parseEnv } from '../src/config/env.js';
import { updateProfileSchema } from '../src/modules/users/users.schema.js';
import { registerSchema } from '../src/modules/auth/auth.schema.js';
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashOtp,
  hashPassword,
  hashSha256Hex,
  timingSafeEqualHex,
  verifyPassword,
} from '../src/utils/crypto.js';
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';

const BASE_TEST_ENV = {
  NODE_ENV: 'test',
  PORT: '4000',
  TRUST_PROXY: '0',
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgresql://postgres:localtest@localhost:5432/ecommerce_test',
  DATABASE_SSL: 'false',
  DATABASE_POOL_MAX: '5',
  CORS_ALLOWED_ORIGINS: 'http://localhost:8081',
  JWT_ACCESS_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef',
  JWT_ISSUER: 'secure-ecommerce-api',
  JWT_AUDIENCE: 'secure-ecommerce-mobile',
  JWT_ACCESS_TTL_SECONDS: '900',
  REFRESH_TOKEN_TTL_DAYS: '30',
  OTP_PEPPER: 'fedcba9876543210fedcba9876543210fedcba9876543210',
  OTP_TTL_MINUTES: '10',
  MAX_FAILED_LOGIN_ATTEMPTS: '5',
  LOCKOUT_DURATION_MINUTES: '15',
  CURRENT_PRIVACY_POLICY_VERSION: '2026-01-v1',
  CURRENT_TOS_VERSION: '2026-01-v1',
};

test('parseEnv fails fast on missing secret or wildcard CORS', () => {
  assert.throws(() => parseEnv({ ...BASE_TEST_ENV, JWT_ACCESS_SECRET: 'short' }), /JWT_ACCESS_SECRET/);
  assert.throws(
    () => parseEnv({ ...BASE_TEST_ENV, CORS_ALLOWED_ORIGINS: '*' }),
    /Wildcard "\*" is forbidden/
  );
  assert.throws(
    () =>
      parseEnv({
        ...BASE_TEST_ENV,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'CHANGE_ME_0123456789abcdef0123456789abcdef',
        DATABASE_SSL: 'true',
        CORS_ALLOWED_ORIGINS: 'https://app.example.com',
      }),
    /Placeholder JWT_ACCESS_SECRET is forbidden/
  );
});

test('Argon2id hashing and verification works', async () => {
  const hash = await hashPassword('StrongP@ssword123!');
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(await verifyPassword(hash, 'StrongP@ssword123!'), true);
  assert.equal(await verifyPassword(hash, 'WrongPassword123!'), false);
});

test('OTP hashing and constant-time comparison', () => {
  const otp = generateNumericOtp(6);
  assert.match(otp, /^\d{6}$/);
  const h1 = hashOtp(otp, 'user-1', 'email_verify', BASE_TEST_ENV.OTP_PEPPER);
  const h2 = hashOtp(otp, 'user-1', 'email_verify', BASE_TEST_ENV.OTP_PEPPER);
  const hWrong = hashOtp('000000', 'user-1', 'email_verify', BASE_TEST_ENV.OTP_PEPPER);
  assert.equal(timingSafeEqualHex(h1, h2), true);
  assert.equal(timingSafeEqualHex(h1, hWrong), false);
});

test('Refresh token SHA-256 hashing produces 64 hex chars', () => {
  const token = generateOpaqueToken(32);
  const digest = hashSha256Hex(token);
  assert.equal(digest.length, 64);
});

test('JWT access token signs and verifies claims', () => {
  Object.assign(process.env, BASE_TEST_ENV);
  const signed = signAccessToken({
    userId: '11111111-1111-4111-8111-111111111111',
    sessionId: '22222222-2222-4222-8222-222222222222',
    role: 'customer',
  });
  assert.equal(signed.expiresInSeconds, 900);
  const claims = verifyAccessToken(signed.token);
  assert.equal(claims.sub, '11111111-1111-4111-8111-111111111111');
  assert.equal(claims.sid, '22222222-2222-4222-8222-222222222222');
  assert.equal(claims.role, 'customer');
});

test('Strict Zod schemas reject mass assignment fields like role', () => {
  const profileAttempt = updateProfileSchema.safeParse({
    fullName: 'Alice',
    role: 'admin',
  });
  assert.equal(profileAttempt.success, false);

  const registerAttempt = registerSchema.safeParse({
    email: 'alice@example.com',
    password: 'StrongP@ssword123!',
    fullName: 'Alice',
    acceptTerms: true,
    acceptPrivacyPolicy: true,
    role: 'admin',
  });
  assert.equal(registerAttempt.success, false);
});

test('Pino redaction masks sensitive fields in structured logs', () => {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });
  const logger = pino(
    {
      redact: {
        paths: ['password', 'token', 'otp', 'email', 'phone'],
        censor: '[REDACTED]',
      },
    },
    stream
  );

  logger.info({
    password: 'secret-password',
    token: 'secret-token',
    otp: '123456',
    email: 'user@example.com',
    phone: '+66812345678',
    safeField: 'visible',
  });

  const output = chunks.join('');
  assert.equal(output.includes('secret-password'), false);
  assert.equal(output.includes('secret-token'), false);
  assert.equal(output.includes('123456'), false);
  assert.equal(output.includes('user@example.com'), false);
  assert.equal(output.includes('+66812345678'), false);
  assert.equal(output.includes('visible'), true);
});
