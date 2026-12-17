import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { UnauthorizedError } from './errors.js';

export type UserRole = 'customer' | 'admin';

export interface AccessTokenClaims {
  sub: string;
  sid: string;
  role: UserRole;
  jti: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

export function signAccessToken(payload: {
  userId: string;
  sessionId: string;
  role: UserRole;
}): { token: string; expiresInSeconds: number } {
  const env = getEnv();
  const token = jwt.sign(
    {
      sid: payload.sessionId,
      role: payload.role,
    },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: 'HS256',
      subject: payload.userId,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      expiresIn: env.JWT_ACCESS_TTL_SECONDS,
      jwtid: crypto.randomUUID(),
    }
  );

  return {
    token,
    expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
  };
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  const env = getEnv();
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });

    if (typeof decoded === 'string' || !decoded.sub || typeof decoded.sid !== 'string') {
      throw new UnauthorizedError('AUTH_TOKEN_INVALID', 'Invalid access token');
    }

    const role = decoded.role;
    if (role !== 'customer' && role !== 'admin') {
      throw new UnauthorizedError('AUTH_TOKEN_INVALID', 'Invalid access token role');
    }

    return decoded as unknown as AccessTokenClaims;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('AUTH_TOKEN_EXPIRED', 'Access token has expired');
    }
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    throw new UnauthorizedError('AUTH_TOKEN_INVALID', 'Invalid access token');
  }
}
