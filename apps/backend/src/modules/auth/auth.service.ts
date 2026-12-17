import crypto from 'node:crypto';
import { getEnv } from '../../config/env.js';
import { withTransaction } from '../../db/pool.js';
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashOtp,
  hashPassword,
  hashSha256Hex,
  timingSafeEqualHex,
  verifyPassword,
} from '../../utils/crypto.js';
import {
  ConflictError,
  ForbiddenError,
  LockedError,
  UnauthorizedError,
} from '../../utils/errors.js';
import { signAccessToken, type UserRole } from '../../utils/jwt.js';
import { dispatchOtpEmail } from '../../utils/mailer.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { insertConsentRecord } from '../consents/consents.repository.js';
import * as authRepo from './auth.repository.js';
import type {
  ForgotPasswordInput,
  LoginInput,
  RefreshInput,
  RegisterInput,
  ResendOtpInput,
  ResetPasswordInput,
  VerifyOtpInput,
} from './auth.schema.js';

export interface RequestContext {
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
  };
}

// Dummy Argon2id hash generated at startup/lazily to equalize timing when email does not exist
let dummyPasswordHash: string | null = null;
async function getDummyHash(): Promise<string> {
  if (!dummyPasswordHash) {
    dummyPasswordHash = await hashPassword('DummyPassword_ForTimingEqualization_#2026!');
  }
  return dummyPasswordHash;
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60_000);
}

export async function registerCustomer(
  input: RegisterInput,
  ctx: RequestContext
): Promise<{ userId: string; email: string; verificationRequired: true }> {
  const env = getEnv();
  const passwordHash = await hashPassword(input.password);
  const otp = generateNumericOtp(6);

  const created = await withTransaction(async (client) => {
    const existing = await authRepo.findActiveUserByEmail(input.email, client);
    if (existing) {
      throw new ConflictError('EMAIL_ALREADY_EXISTS', 'An account with this email already exists');
    }

    const user = await authRepo.insertCustomerUser(client, {
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      phone: input.phone ?? null,
    });

    const otpHash = hashOtp(otp, user.id, 'email_verify', env.OTP_PEPPER);
    await authRepo.insertOtpVerification(client, {
      userId: user.id,
      purpose: 'email_verify',
      codeHash: otpHash,
      expiresAt: addMinutes(new Date(), env.OTP_TTL_MINUTES),
    });

    await insertConsentRecord(client, {
      userId: user.id,
      consentType: 'terms_of_service',
      policyVersion: env.CURRENT_TOS_VERSION,
      granted: true,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    await insertConsentRecord(client, {
      userId: user.id,
      consentType: 'privacy_policy',
      policyVersion: env.CURRENT_PRIVACY_POLICY_VERSION,
      granted: true,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    if (input.marketingConsent) {
      await insertConsentRecord(client, {
        userId: user.id,
        consentType: 'marketing_email',
        policyVersion: env.CURRENT_PRIVACY_POLICY_VERSION,
        granted: true,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      });
    }

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: 'USER_REGISTERED',
        targetType: 'user',
        targetId: user.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
      client
    );

    return user;
  });

  await dispatchOtpEmail({
    email: created.email,
    otp,
    purpose: 'email_verify',
    expiresMinutes: env.OTP_TTL_MINUTES,
  });

  return {
    userId: created.id,
    email: created.email,
    verificationRequired: true,
  };
}

export async function verifyEmailOtp(
  input: VerifyOtpInput,
  ctx: RequestContext
): Promise<{ verified: true }> {
  const env = getEnv();

  await withTransaction(async (client) => {
    const user = await authRepo.findActiveUserByEmail(input.email, client);
    if (!user) {
      throw new UnauthorizedError('AUTH_OTP_INVALID', 'Invalid or expired verification code');
    }

    if (user.is_verified) {
      return;
    }

    const otpRecord = await authRepo.findLatestActiveOtp(client, user.id, 'email_verify');
    if (!otpRecord) {
      throw new UnauthorizedError('AUTH_OTP_INVALID', 'Invalid or expired verification code');
    }

    if (otpRecord.expires_at.getTime() <= Date.now()) {
      throw new UnauthorizedError('AUTH_OTP_EXPIRED', 'Verification code has expired');
    }

    if (otpRecord.attempts >= otpRecord.max_attempts) {
      throw new UnauthorizedError(
        'AUTH_OTP_MAX_ATTEMPTS',
        'Too many invalid verification attempts; request a new code'
      );
    }

    const candidateHash = hashOtp(input.otp, user.id, 'email_verify', env.OTP_PEPPER);
    if (!timingSafeEqualHex(candidateHash, otpRecord.code_hash)) {
      await authRepo.incrementOtpAttempts(client, otpRecord.id);
      throw new UnauthorizedError('AUTH_OTP_INVALID', 'Invalid or expired verification code');
    }

    await authRepo.consumeOtp(client, otpRecord.id);
    await authRepo.markUserVerified(client, user.id);

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: 'EMAIL_VERIFIED',
        targetType: 'user',
        targetId: user.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
      client
    );
  });

  return { verified: true };
}

export async function resendVerificationOtp(input: ResendOtpInput): Promise<{ sent: true }> {
  const env = getEnv();
  const user = await authRepo.findActiveUserByEmail(input.email);

  // Anti-enumeration: always return success even if email does not exist or is already verified
  if (!user || user.is_verified || !user.is_active) {
    return { sent: true };
  }

  const otp = generateNumericOtp(6);
  const otpHash = hashOtp(otp, user.id, 'email_verify', env.OTP_PEPPER);

  await withTransaction(async (client) => {
    await authRepo.insertOtpVerification(client, {
      userId: user.id,
      purpose: 'email_verify',
      codeHash: otpHash,
      expiresAt: addMinutes(new Date(), env.OTP_TTL_MINUTES),
    });
  });

  await dispatchOtpEmail({
    email: user.email,
    otp,
    purpose: 'email_verify',
    expiresMinutes: env.OTP_TTL_MINUTES,
  });

  return { sent: true };
}

export async function login(
  input: LoginInput,
  ctx: RequestContext
): Promise<AuthTokensResponse> {
  const env = getEnv();
  const user = await authRepo.findActiveUserByEmail(input.email);

  if (!user) {
    // Perform dummy Argon2id verification to mitigate user enumeration via timing
    await verifyPassword(await getDummyHash(), input.password);
    await recordAuditLog({
      action: 'LOGIN_FAILED',
      targetType: 'user',
      status: 'failure',
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: { reason: 'unknown_email' },
    });
    throw new UnauthorizedError('AUTH_INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (!user.is_active) {
    throw new ForbiddenError('AUTH_ACCOUNT_DISABLED', 'This account has been disabled');
  }

  if (user.locked_until && user.locked_until.getTime() > Date.now()) {
    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'LOGIN_FAILED',
      targetType: 'user',
      targetId: user.id,
      status: 'failure',
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: { reason: 'account_locked' },
    });
    throw new LockedError(
      'Account is temporarily locked due to repeated failed login attempts'
    );
  }

  const passwordValid = await verifyPassword(user.password_hash, input.password);
  if (!passwordValid) {
    const newAttempts = user.failed_login_attempts + 1;
    const shouldLock = newAttempts >= env.MAX_FAILED_LOGIN_ATTEMPTS;
    // Exponential backoff multiplier after threshold: 1x, 2x, 4x capped at 4x
    const multiplier = shouldLock
      ? Math.min(4, 2 ** (newAttempts - env.MAX_FAILED_LOGIN_ATTEMPTS))
      : 0;
    const lockedUntil = shouldLock
      ? addMinutes(new Date(), env.LOCKOUT_DURATION_MINUTES * multiplier)
      : null;

    await authRepo.recordFailedLoginAttempt(user.id, newAttempts, lockedUntil);
    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: shouldLock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
      targetType: 'user',
      targetId: user.id,
      status: 'failure',
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      metadata: { attempts: newAttempts, locked: shouldLock },
    });

    if (shouldLock) {
      throw new LockedError(
        'Account is temporarily locked due to repeated failed login attempts'
      );
    }
    throw new UnauthorizedError('AUTH_INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (!user.is_verified) {
    throw new ForbiddenError(
      'AUTH_EMAIL_NOT_VERIFIED',
      'Please verify your email address before signing in'
    );
  }

  const refreshToken = generateOpaqueToken(32);
  const refreshTokenHash = hashSha256Hex(refreshToken);
  const tokenFamilyId = crypto.randomUUID();
  const refreshExpiresAt = addDays(new Date(), env.REFRESH_TOKEN_TTL_DAYS);

  const sessionId = await withTransaction(async (client) => {
    const sid = await authRepo.resetLoginFailuresAndCreateSession(client, {
      userId: user.id,
      tokenFamilyId,
      refreshTokenHash,
      deviceName: input.deviceName ?? null,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      expiresAt: refreshExpiresAt,
    });

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: 'LOGIN_SUCCESS',
        targetType: 'session',
        targetId: sid,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
      client
    );

    return sid;
  });

  const access = signAccessToken({
    userId: user.id,
    sessionId,
    role: user.role,
  });

  return {
    accessToken: access.token,
    refreshToken,
    tokenType: 'Bearer',
    expiresInSeconds: access.expiresInSeconds,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
    },
  };
}

export async function refreshSession(
  input: RefreshInput,
  ctx: RequestContext
): Promise<{
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
}> {
  const env = getEnv();
  const incomingHash = hashSha256Hex(input.refreshToken);
  const nextRefreshToken = generateOpaqueToken(32);
  const nextRefreshTokenHash = hashSha256Hex(nextRefreshToken);
  const nextExpiresAt = addDays(new Date(), env.REFRESH_TOKEN_TTL_DAYS);

  const rotated = await withTransaction(async (client) => {
    const session = await authRepo.findSessionByTokenHashForUpdate(client, incomingHash);
    if (!session) {
      throw new UnauthorizedError('AUTH_TOKEN_INVALID', 'Invalid refresh token');
    }

    // REUSE DETECTION:
    // If a previously rotated or revoked refresh token is presented again,
    // revoke the entire token family immediately to contain token theft.
    if (session.revoked_at !== null || session.replaced_by_session_id !== null) {
      await authRepo.revokeTokenFamily(client, session.token_family_id, 'reuse_detected');
      await recordAuditLog(
        {
          actorUserId: session.user_id,
          actorRole: session.role,
          action: 'TOKEN_REFRESH_REUSE_DETECTED',
          targetType: 'session_family',
          targetId: session.token_family_id,
          status: 'failure',
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          requestId: ctx.requestId,
          metadata: { replayedSessionId: session.id },
        },
        client
      );
      throw new UnauthorizedError(
        'AUTH_TOKEN_REUSE_DETECTED',
        'Refresh token reuse detected; all sessions in this family have been revoked'
      );
    }

    if (
      session.expires_at.getTime() <= Date.now() ||
      !session.user_is_active ||
      session.user_deleted_at !== null
    ) {
      await authRepo.revokeTokenFamily(client, session.token_family_id, 'expired_or_inactive');
      throw new UnauthorizedError('AUTH_TOKEN_EXPIRED', 'Refresh token has expired');
    }

    const newSessionId = await authRepo.rotateSession(client, {
      oldSessionId: session.id,
      userId: session.user_id,
      tokenFamilyId: session.token_family_id,
      newRefreshTokenHash: nextRefreshTokenHash,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      expiresAt: nextExpiresAt,
    });

    return {
      userId: session.user_id,
      role: session.role,
      newSessionId,
    };
  });

  const access = signAccessToken({
    userId: rotated.userId,
    sessionId: rotated.newSessionId,
    role: rotated.role,
  });

  return {
    accessToken: access.token,
    refreshToken: nextRefreshToken,
    tokenType: 'Bearer',
    expiresInSeconds: access.expiresInSeconds,
  };
}

export async function logoutCurrentSession(
  actor: { userId: string; sessionId: string; role: UserRole },
  ctx: RequestContext
): Promise<void> {
  await authRepo.revokeSessionById(actor.sessionId, actor.userId, 'user_logout');
  await recordAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: 'LOGOUT',
    targetType: 'session',
    targetId: actor.sessionId,
    status: 'success',
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
  });
}

export async function logoutAllSessions(
  actor: { userId: string; role: UserRole },
  ctx: RequestContext
): Promise<void> {
  await authRepo.revokeAllUserSessions(actor.userId, 'user_logout_all');
  await recordAuditLog({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: 'LOGOUT_ALL',
    targetType: 'user',
    targetId: actor.userId,
    status: 'success',
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
  });
}

export async function requestPasswordReset(
  input: ForgotPasswordInput,
  ctx: RequestContext
): Promise<{ sent: true }> {
  const env = getEnv();
  const user = await authRepo.findActiveUserByEmail(input.email);

  // Anti-enumeration: identical response regardless of account existence
  if (!user || !user.is_active) {
    return { sent: true };
  }

  const otp = generateNumericOtp(6);
  const otpHash = hashOtp(otp, user.id, 'password_reset', env.OTP_PEPPER);

  await withTransaction(async (client) => {
    await authRepo.insertOtpVerification(client, {
      userId: user.id,
      purpose: 'password_reset',
      codeHash: otpHash,
      expiresAt: addMinutes(new Date(), env.OTP_TTL_MINUTES),
    });

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: 'PASSWORD_RESET_REQUESTED',
        targetType: 'user',
        targetId: user.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
      client
    );
  });

  await dispatchOtpEmail({
    email: user.email,
    otp,
    purpose: 'password_reset',
    expiresMinutes: env.OTP_TTL_MINUTES,
  });

  return { sent: true };
}

export async function resetPassword(
  input: ResetPasswordInput,
  ctx: RequestContext
): Promise<{ reset: true }> {
  const env = getEnv();
  const newPasswordHash = await hashPassword(input.newPassword);

  await withTransaction(async (client) => {
    const user = await authRepo.findActiveUserByEmail(input.email, client);
    if (!user || !user.is_active) {
      throw new UnauthorizedError('AUTH_OTP_INVALID', 'Invalid or expired reset code');
    }

    const otpRecord = await authRepo.findLatestActiveOtp(client, user.id, 'password_reset');
    if (!otpRecord) {
      throw new UnauthorizedError('AUTH_OTP_INVALID', 'Invalid or expired reset code');
    }

    if (otpRecord.expires_at.getTime() <= Date.now()) {
      throw new UnauthorizedError('AUTH_OTP_EXPIRED', 'Reset code has expired');
    }

    if (otpRecord.attempts >= otpRecord.max_attempts) {
      throw new UnauthorizedError(
        'AUTH_OTP_MAX_ATTEMPTS',
        'Too many invalid reset attempts; request a new code'
      );
    }

    const candidateHash = hashOtp(input.otp, user.id, 'password_reset', env.OTP_PEPPER);
    if (!timingSafeEqualHex(candidateHash, otpRecord.code_hash)) {
      await authRepo.incrementOtpAttempts(client, otpRecord.id);
      throw new UnauthorizedError('AUTH_OTP_INVALID', 'Invalid or expired reset code');
    }

    await authRepo.consumeOtp(client, otpRecord.id);
    await authRepo.updateUserPassword(client, user.id, newPasswordHash);
    // Revoke every active refresh session on password reset
    await authRepo.revokeAllUserSessions(user.id, 'password_reset', client);

    await recordAuditLog(
      {
        actorUserId: user.id,
        actorRole: user.role,
        action: 'PASSWORD_RESET_COMPLETED',
        targetType: 'user',
        targetId: user.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
      client
    );
  });

  return { reset: true };
}
